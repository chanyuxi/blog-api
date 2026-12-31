import type { Database } from '@/db'

import { randomBytes, randomUUID } from 'node:crypto'
import process from 'node:process'
import { URL } from 'node:url'

import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ThrottlerStorageService } from '@nestjs/throttler'
import { eq, sql, TransactionRollbackError } from 'drizzle-orm'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client, Pool } from 'pg'
import { aroundAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { envSchema } from '@/core/config/env'
import { schema } from '@/db/drizzle-schema'
import { categories, commentBoosts, entries, entryBoosts, entryComments, profiles, SITE_COUNTER_NAMES, siteCounters } from '@/db/schema/app'
import { authUser } from '@/db/schema/auth'
import { createAuth } from '@/modules/auth/factory'
import { BoostRateLimit } from '@/modules/interactions/boosts/rate-limit'
import { BoostsRepository } from '@/modules/interactions/repository/boosts'
import { CommentsRepository } from '@/modules/interactions/repository/comments'
import { isPublishedPost } from '@/modules/interactions/repository/sql/queries'
import { BoostsService } from '@/modules/interactions/services/boosts'
import { CommentsService } from '@/modules/interactions/services/comments'
import { PostsRepository } from '@/modules/posts/repository/repository'
import { AuthorPostsService } from '@/modules/posts/services/author'
import { PublicPostsService } from '@/modules/posts/services/public'
import { selectProfile } from '@/modules/user-profiles/repository/sql/queries'

const connectionString = process.env.TEST_DATABASE_URL

describe.skipIf(!connectionString)('PostgreSQL migrations', () => {
  const client = new Client({ connectionString })
  let db: Database
  let categoryId: string
  const existingId = randomUUID()
  const missingId = randomUUID()
  const existingPostId = randomUUID()

  const oldRoot = randomUUID()
  const oldReply = randomUUID()

  // Repository transactions use savepoints inside the suite's rollback boundary.
  aroundAll(async (runSuite) => {
    await client.connect()

    try {
      await drizzle(client, { schema }).transaction(async (tx) => {
        db = tx
        await runSuite()
        tx.rollback()
      })
    }
    catch (error) {
      if (!(error instanceof TransactionRollbackError)) {
        throw error
      }
    }
    finally {
      await client.end()
    }
  }, 30000)

  beforeAll(async () => {
    const migrations = readMigrationFiles({ migrationsFolder: './drizzle' })

    for (const [index, migration] of migrations.entries()) {
      // Seed both states supported by the database before migration 0002.
      if (index === 2) {
        await db.insert(authUser).values([
          { email: 'owner@example.com', id: existingId, name: 'Login' },
          { email: 'reader@example.com', id: missingId, name: ' Reader ' },
        ])

        await db.insert(profiles).values({
          bio: 'Existing bio',
          displayName: 'Chosen name',
          profileCompletedAt: new Date('2026-01-01'),
          role: 'owner',
          userId: existingId,
        })
      }

      if (index === 4) {
        await client.query('insert into app.entries (author_id, id, title) values ($1, $2, $3)', [
          existingId, existingPostId, 'Before the entry kind migration',
        ])
      }

      if (index === 5) {
        await client.query(`
          INSERT INTO app.entry_comments (id, entry_id, author_id, parent_id, body, updated_at)
          VALUES ($1, $3, $4, NULL, 'Root', '2026-01-01T00:00:00Z'),
                 ($2, $3, $4, $1, 'Reply', '2026-01-02T00:00:00Z')
        `, [oldRoot, oldReply, existingPostId, existingId])
      }

      for (const statement of migration.sql) {
        await client.query(statement)
      }
    }

    const [tech] = await db.select().from(categories).where(eq(categories.slug, 'tech'))

    categoryId = tech!.id
  }, 30000)

  it('requires a one-time email code at registration and only a password afterwards', async ({ onTestFinished }) => {
    const config = envSchema.parse({
      AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: connectionString,
      NODE_ENV: 'development',
    })
    const auth = createAuth(db, new ConfigService(config), null)
    const log = vi.spyOn(Logger, 'log').mockImplementation(() => {})
    const email = 'signup@example.com'
    const credentials = { email, password: 'a-test-password' }
    const post = (path: string, data: object) => auth.handler(
      new Request(`http://localhost:3000/api/auth/${path}`, {
        body: JSON.stringify(data),
        headers: { 'content-type': 'application/json', 'x-client-ip': '127.0.0.1' },
        method: 'POST',
      }),
    )

    onTestFinished(() => {
      log.mockRestore()
    })

    const signup = await post('sign-up/email', { ...credentials, name: 'Sign Up' })

    expect(signup.status).toBe(200)
    expect(signup.headers.has('set-cookie')).toBe(false)
    expect(await signup.json()).toMatchObject({ token: null, user: { emailVerified: false } })
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(email), 'AuthEmail')

    const denied = await post('sign-in/email', credentials)

    expect(denied.status).toBe(403)
    expect(await denied.json()).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' })
    expect(log).toHaveBeenCalledTimes(1)
    expect((await post('sign-in/email-otp', { email, otp: '123456' })).status).toBe(404)

    const verify = (otp: string) => post('email-otp/verify-email', { email, otp })

    expect((await verify('invalid')).status).toBe(400)
    expect((await post('send-verification-email', { email })).status).toBe(200)
    expect(log).toHaveBeenCalledTimes(2)

    const otp = String(log.mock.lastCall?.[0]).match(/\b\d{6}\b/)?.[0]

    expect(otp).toBeDefined()
    const verified = await verify(otp!)

    expect(verified.status).toBe(200)
    expect(verified.headers.get('set-cookie')).toContain('chanyuxi.session_token')
    expect(await verified.json()).toMatchObject({ status: true, user: { emailVerified: true } })
    expect((await verify(otp!)).status).toBe(400)
    expect((await post('sign-in/email', credentials)).status).toBe(200)
    expect(log).toHaveBeenCalledTimes(2)
  })

  it('migrates previous replies without changing their edit times', async () => {
    const repository = new CommentsRepository(db)

    expect(await repository.getCommentById(oldRoot)).toMatchObject({ replyTo: null, rootId: null })
    expect(await repository.getCommentById(oldReply)).toMatchObject({
      replyTo: { authorId: existingId, id: oldRoot },
      rootId: oldRoot,
      updatedAt: new Date('2026-01-02'),
    })
  })

  it('backfills only missing profiles and preserves existing roles and setup', async () => {
    expect(await selectProfile(db, existingId)).toMatchObject([{
      bio: 'Existing bio',
      displayName: 'Chosen name',
      profileCompletedAt: new Date('2026-01-01'),
      role: 'owner',
    }])

    expect(await selectProfile(db, missingId)).toMatchObject([{
      displayName: 'Reader',
      profileCompletedAt: null,
      role: 'user',
    }])
  })

  it('preserves existing posts and accepts only post as the entry kind', async () => {
    const kinds = await client.query('SELECT enum_range(NULL::app.entry_kind)::text[] AS kinds')

    expect(kinds.rows).toEqual([{ kinds: ['post'] }])

    const [post] = await db.select().from(entries).where(eq(entries.id, existingPostId))

    expect(post).toMatchObject({ authorId: existingId, kind: 'post', title: 'Before the entry kind migration' })
  })

  it('counts posts on the same connection that used the previous entry kind enum', async () => {
    const counter = async () => {
      const [row] = await db.select().from(siteCounters)
        .where(eq(siteCounters.name, SITE_COUNTER_NAMES.PublishedPosts))

      return row?.value
    }
    const id = randomUUID()

    expect(await counter()).toBe(0)
    await db.insert(entries).values({
      authorId: existingId,
      categoryId,
      id,
      publishedAt: new Date(),
      status: 'published',
      title: 'After the entry kind migration',
    })

    expect(await counter()).toBe(1)
    await db.update(entries).set({ deletedAt: new Date() }).where(eq(entries.id, id))
    expect(await counter()).toBe(0)
    await db.update(entries).set({ deletedAt: null }).where(eq(entries.id, id))
    expect(await counter()).toBe(1)
    await db.delete(entries).where(eq(entries.id, id))
    expect(await counter()).toBe(0)
  })

  it('creates an incomplete profile on insert and removes it with the account', async () => {
    const id = randomUUID()

    await db.insert(authUser).values({ email: 'author@example.com', id, name: ' Author ' })
    expect(await selectProfile(db, id)).toMatchObject([{
      avatarUrl: null,
      bio: null,
      displayName: 'Author',
      profileCompletedAt: null,
      role: 'user',
    }])

    await db.delete(authUser).where(eq(authUser.id, id))
    expect(await selectProfile(db, id)).toEqual([])
  })

  it('rolls back the account if its profile cannot be inserted', async () => {
    await client.query('SAVEPOINT registration')
    await client.query('ALTER TABLE app.profiles ADD CHECK (display_name <> \'Blocked\')')
    await expect(client.query(
      'INSERT INTO auth."user" (email, name) VALUES ($1, $2)',
      ['blocked@example.com', 'Blocked'],
    )).rejects.toMatchObject({ code: '23514', table: 'profiles' })

    await client.query('ROLLBACK TO registration')
    const users = await db.select().from(authUser).where(eq(authUser.email, 'blocked@example.com'))

    expect(users).toEqual([])
  })

  it('distinguishes identical titles and limits interactions to published, live posts', async () => {
    const posts = new PostsRepository(db)
    const id = randomUUID()
    const draftId = randomUUID()
    const post = { authorId: existingId, title: 'Same title' }

    await db.insert(entries).values([
      { ...post, categoryId, id, publishedAt: new Date(), status: 'published' },
      { ...post, id: draftId },
    ])

    expect(await posts.getDetailById(id)).toMatchObject({
      author: { avatarUrl: null, displayName: 'Chosen name', id: existingId },
      id,
      status: 'published',
    })

    expect(await isPublishedPost(db, id)).toBe(true)
    expect(await isPublishedPost(db, draftId)).toBe(false)

    await db.update(entries).set({ deletedAt: new Date() }).where(eq(entries.id, id))
    expect(await posts.getDetailById(id)).toBeUndefined()
    expect(await isPublishedPost(db, id)).toBe(false)
  })

  it('keeps author IDs and numeric counts when profiles are missing', async () => {
    const authorId = randomUUID()
    const entryId = randomUUID()
    const commentId = randomUUID()
    const author = { avatarUrl: null, displayName: null, id: authorId }

    await db.insert(authUser).values({ email: 'missing-profile@example.com', id: authorId, name: 'Author' })
    await db.delete(profiles).where(eq(profiles.userId, authorId))
    await db.insert(entries).values({
      authorId,
      categoryId,
      id: entryId,
      publishedAt: new Date(),
      status: 'published',
      title: 'Missing profile',
    })

    await db.insert(entryComments).values({ authorId, body: 'Comment', entryId, id: commentId })

    const posts = new PostsRepository(db)
    const comments = new CommentsRepository(db)

    expect(await posts.getDetailById(entryId)).toMatchObject({
      author,
      commentCount: 1,
      likeCount: 0,
    })

    expect(await comments.getCommentById(commentId)).toMatchObject({ author, entryId })
  })

  it('allows arbitrary replies and independent likes, and hides only deleted targets', async () => {
    const entryId = randomUUID()
    const other = randomUUID()
    const service = new CommentsService(new CommentsRepository(db), { getRole: async () => undefined })
    const post = { authorId: existingId, categoryId, publishedAt: new Date(), status: 'published' as const, title: 'Comments' }

    await db.insert(entries).values([{ ...post, id: entryId }, { ...post, id: other }])

    const root = await service.create(existingId, entryId, { body: 'Root' })
    const middle = await service.create(missingId, entryId, { body: 'Reply', replyToId: root.id })
    const deep = await service.create(existingId, entryId, { body: 'More', replyToId: middle.id })
    const last = await service.create(missingId, entryId, { body: 'Again', replyToId: deep.id })

    expect(middle).toMatchObject({ replyTo: { id: root.id }, rootId: root.id })
    expect(deep).toMatchObject({
      replyTo: { author: { displayName: 'Reader', id: missingId }, id: middle.id },
      rootId: root.id,
    })

    expect(last).toMatchObject({ replyTo: { id: deep.id }, rootId: root.id })
    await expect(service.create(existingId, other, { body: 'Cross-post', replyToId: middle.id }))
      .rejects.toMatchObject({ status: 400 })

    await expect(service.setLike(existingId, other, deep.id, true)).rejects.toMatchObject({ status: 404 })
    await expect(service.listReplies(other, root.id, { limit: 5 })).rejects.toMatchObject({ status: 404 })
    await expect(service.listReplies(entryId, deep.id, { limit: 5 })).rejects.toMatchObject({ status: 404 })

    expect(await service.setLike(existingId, entryId, root.id, true)).toEqual({ likeCount: 1, liked: true })

    for (let i = 0; i < 2; i++) {
      expect(await service.setLike(missingId, entryId, deep.id, true)).toEqual({ likeCount: 1, liked: true })
    }

    expect(await service.setLike(existingId, entryId, deep.id, true)).toEqual({ likeCount: 2, liked: true })
    const signedIn = await service.list(entryId, { limit: 5 }, existingId)

    expect(signedIn.items[0]).toMatchObject({ likeCount: 1, liked: true, repliesNextCursor: null, replyCount: 3 })
    expect(signedIn.items[0]?.replies.find(item => item.id === deep.id)).toMatchObject({ likeCount: 2, liked: true })
    expect((await service.list(entryId, { limit: 5 })).items[0]).toMatchObject({ likeCount: 1, liked: false })

    for (let i = 0; i < 2; i++) {
      expect(await service.setLike(existingId, entryId, deep.id, false)).toEqual({ likeCount: 1, liked: false })
    }

    await service.delete(missingId, entryId, middle.id)
    const remaining = await service.listReplies(entryId, root.id, { limit: 5 }, missingId)

    expect(remaining.items).toHaveLength(2)
    expect(remaining.items.find(item => item.id === deep.id)).toMatchObject({ likeCount: 1, liked: true, replyTo: null })
    expect(remaining.items.find(item => item.id === last.id)?.replyTo?.id).toBe(deep.id)
    await expect(service.create(existingId, entryId, { body: 'Gone', replyToId: middle.id }))
      .rejects.toMatchObject({ status: 400 })

    await expect(service.setLike(existingId, entryId, middle.id, true)).rejects.toMatchObject({ status: 404 })

    await service.delete(existingId, entryId, root.id)
    expect((await service.list(entryId, { limit: 5 })).items).toEqual([])
    await expect(service.listReplies(entryId, root.id, { limit: 5 })).rejects.toMatchObject({ status: 404 })
    await expect(service.setLike(existingId, entryId, deep.id, true)).rejects.toMatchObject({ status: 404 })
    expect(await new PostsRepository(db).getDetailById(entryId)).toMatchObject({ commentCount: 0, likeCount: 0 })
  })

  it('pages each preview oldest first across ties and PostgreSQL microseconds', async () => {
    const entryId = randomUUID()
    const service = new CommentsService(new CommentsRepository(db), { getRole: async () => undefined })
    const authorId = existingId

    await db.insert(entries).values({
      authorId, categoryId, id: entryId, publishedAt: new Date(), status: 'published', title: 'Paged replies',
    })

    const expected = new Map<string, string[]>()

    for (const body of ['One', 'Two']) {
      const root = await service.create(authorId, entryId, { body })
      const ids = Array.from({ length: 6 }, () => randomUUID()).sort()
      const first = ids.pop()!
      const replies = [first, ...ids]

      expected.set(root.id, replies)
      await db.insert(entryComments).values(replies.map((id, index) => ({
        authorId,
        body: 'reply',
        createdAt: index === 0
          ? sql`timestamptz '2026-01-02 00:00:00.123123+00'`
          : sql`timestamptz '2026-01-02 00:00:00.123456+00'`,
        entryId,
        id,
        replyToId: root.id,
        rootId: root.id,
      })))
    }

    const page = await service.list(entryId, { limit: 2 })

    expect(page.items).toHaveLength(2)

    for (const thread of page.items) {
      expect(thread.replyCount).toBe(6)
      expect(thread.replies).toHaveLength(3)
      expect(thread.repliesNextCursor).toBeTruthy()
      const next = await service.listReplies(entryId, thread.id, { cursor: thread.repliesNextCursor!, limit: 2 })
      const end = await service.listReplies(entryId, thread.id, { cursor: next.nextCursor!, limit: 2 })

      expect(end.nextCursor).toBeNull()
      expect([...thread.replies, ...next.items, ...end.items].map(item => item.id)).toEqual(expected.get(thread.id))
    }
  })

  it('uses the remaining sort keys to page through tied posts and comments', async () => {
    const authorId = missingId
    const title = 'Pagination fixture'
    const first = '00000000-0000-4000-8000-000000000002'
    const second = '00000000-0000-4000-8000-000000000001'
    const third = '00000000-0000-4000-8000-000000000003'
    // PostgreSQL's now() can include microseconds that JS Date cannot retain.
    const time = sql`timestamptz '2026-01-02 00:00:00.123456+00'`
    const earlier = sql`timestamptz '2026-01-02 00:00:00.123123+00'`
    const post = {
      authorId,
      categoryId,
      createdAt: time,
      publishedAt: new Date('2026-01-03T00:00:00.000Z'),
      status: 'published' as const,
      title,
      updatedAt: time,
    }

    await db.insert(entries).values([
      { ...post, id: second },
      { ...post, id: first },
      { ...post, createdAt: earlier, id: third, updatedAt: earlier },
    ])

    const comment = { authorId, body: 'Comment', createdAt: time, entryId: first }

    await db.insert(entryComments).values([
      { ...comment, id: second },
      { ...comment, id: first },
      { ...comment, createdAt: earlier, id: third },
    ])

    const posts = new PostsRepository(db)
    const roles = { getRole: async () => undefined }
    const authorPosts = new AuthorPostsService(posts, roles)
    const publicPosts = new PublicPostsService(posts)
    const comments = new CommentsService(new CommentsRepository(db), roles)

    for (const list of [
      (cursor?: string) => authorPosts.listMine(authorId, 1, cursor),
      (cursor?: string) => publicPosts.listPublished({ cursor, limit: 1, search: title }),
      (cursor?: string) => comments.list(first, { cursor, limit: 1 }),
    ]) {
      const page1 = await list()

      expect(page1.nextCursor).toBeTruthy()
      const page2 = await list(page1.nextCursor ?? undefined)

      expect(page2.nextCursor).toBeTruthy()
      const page3 = await list(page2.nextCursor ?? undefined)

      expect([page1, page2, page3].flatMap(page => page.items.map(item => item.id)))
        .toEqual([first, second, third])

      expect(page3.nextCursor).toBeNull()
    }
  })

  it('seeds selectable categories and enforces publication without losing retired channels', async () => {
    const posts = new PostsRepository(db)
    const service = new AuthorPostsService(posts, { getRole: async () => undefined })
    const available = await posts.listCategories()

    expect(available.map(row => row.slug)).toEqual(['chat', 'tech', 'news'])
    const chat = available[0]!
    const fieldError = { fields: [{ path: 'categoryId' }], status: 400 }
    const draft = await service.create(existingId, { title: 'Uncategorized' })

    expect(draft.category).toBeNull()
    await expect(service.publish(existingId, draft.id, draft.version)).rejects.toMatchObject(fieldError)
    await expect(service.create(existingId, { categoryId: randomUUID(), title: 'Invalid' })).rejects.toMatchObject(fieldError)
    const edited = await service.update(existingId, draft.id, { categoryId: chat.id, version: draft.version })

    expect(edited.category).toEqual(chat)
    const published = await service.publish(existingId, draft.id, edited.version)

    expect(published.category).toEqual(chat)
    const version = (await service.getEditor(existingId, draft.id)).version
    const pending = await service.create(existingId, { categoryId: chat.id, title: 'Pending' })

    await db.update(categories).set({ isActive: false, updatedAt: new Date() }).where(eq(categories.id, chat.id))
    expect((await posts.listCategories()).map(item => item.id)).not.toContain(chat.id)
    await expect(service.publish(existingId, pending.id, pending.version)).rejects.toMatchObject(fieldError)
    await expect(service.create(existingId, { categoryId: chat.id, title: 'Invalid' })).rejects.toMatchObject(fieldError)
    const cleared = await service.update(existingId, pending.id, { categoryId: null, version: pending.version })

    expect(cleared.category).toBeNull()
    await expect(service.update(existingId, pending.id, { categoryId: chat.id, version: cleared.version }))
      .rejects.toMatchObject(fieldError)

    expect(await service.publish(existingId, draft.id, edited.version)).toEqual(published)
    await expect(service.update(existingId, draft.id, { categoryId: null, version }))
      .rejects.toMatchObject(fieldError)

    const changed = await service.update(existingId, draft.id, {
      categoryId: chat.id, title: 'Still here', version,
    })

    expect(changed.category).toEqual(chat)
    expect((await posts.listPublished(2, undefined, { category: chat.slug, search: '' }))[0])
      .toMatchObject({ category: chat, id: draft.id, title: 'Still here' })

    expect(await posts.listPublished(2, undefined, { category: 'absent', search: '' })).toEqual([])
    expect((await service.update(existingId, draft.id, { categoryId, version: changed.version })).category?.id)
      .toBe(categoryId)
  })

  it('shares canonical hashtag spellings and searches visible posts without duplicates', async () => {
    const posts = new PostsRepository(db)
    const author = new AuthorPostsService(posts, { getRole: async () => undefined })
    const reader = new PublicPostsService(posts)
    const create = async (hashtags: string[], category = categoryId) => {
      const draft = await author.create(existingId, { categoryId: category, hashtags, title: 'Find me' })

      return author.publish(existingId, draft.id, draft.version)
    }

    const first = await create(['#React', 'react', 'Java', '中文', '#C#', '#C++', '.NET', '100%'])
    const second = await create(['java', 'react', 'aReact', 'ReactOS'])

    expect(first.hashtags).toEqual(['React', 'Java', '中文', 'C#', 'C++', '.NET', '100%'])
    expect(second.hashtags).toEqual(['Java', 'React', 'aReact', 'ReactOS'])
    await create(['JavaScript'])
    await create(['Java'], (await posts.listCategories()).find(item => item.slug === 'news')!.id)

    const draft = await author.create(existingId, { hashtags: ['ReactDraft'], title: 'Draft only' })
    const removed = await create(['ReactDeleted'])

    await author.delete(existingId, removed.id)
    expect(await posts.suggestHashtags('rea', 10)).toEqual([{ name: 'React' }, { name: 'ReactOS' }, { name: 'aReact' }])
    expect(await posts.suggestHashtags('REA', 1)).toEqual([{ name: 'React' }])
    expect(await posts.suggestHashtags('%', 10)).toEqual([{ name: '100%' }])
    expect(await posts.suggestHashtags('_', 10)).toEqual([])
    expect((await reader.listPublished({ limit: 10, search: 'java' })).items).toHaveLength(4)
    const exact = await reader.listPublished({ category: 'tech', hashtag: 'java', limit: 10, search: '' })

    expect(exact.items.map(item => item.id).sort()).toEqual([first.id, second.id].sort())
    expect((await reader.listPublished({ hashtag: 'missing', limit: 10, search: '' })).items).toEqual([])
    const query = { category: 'tech', hashtag: 'java', limit: 1, search: 'react' }
    const page = await reader.listPublished(query)
    const next = await reader.listPublished({ ...query, cursor: page.nextCursor! })

    expect([...page.items, ...next.items].map(item => item.id).sort()).toEqual([first.id, second.id].sort())
    expect(next.nextCursor).toBeNull()
    const saved = await author.update(existingId, draft.id, { hashtags: ['java', 'REACT'], version: draft.version })

    expect(saved.hashtags).toEqual(['Java', 'React'])
    expect((await author.getEditor(existingId, draft.id)).hashtags).toEqual(saved.hashtags)
    expect(await author.update(existingId, draft.id, { hashtags: ['JAVA', 'React'], version: saved.version })).toEqual(saved)
    expect((await author.update(existingId, draft.id, { hashtags: [], version: saved.version })).hashtags).toEqual([])
  })

  it('checks the migrated schema and rejects invalid Boost bodies even for direct inserts', async () => {
    const tables = await client.query(`
      select to_regclass('app.tags') as old, to_regclass('app.entry_tags') as links,
        to_regclass('app.hashtags') as names, to_regclass('app.entry_hashtags') as current
    `)

    expect(tables.rows).toEqual([{ current: 'app.entry_hashtags', links: null, names: 'app.hashtags', old: null }])
    await expect(db.transaction(tx => tx.insert(entries).values({
      authorId: existingId, publishedAt: new Date(), status: 'published', title: 'Invalid',
    }))).rejects.toMatchObject({ cause: { constraint: 'entries_published_category_check' } })

    for (const body of ['', ' ', '\u00a0', '\t', 'a\r', 'a\n', 'a\u2028', 'a\u2029', '🔥'.repeat(17)]) {
      await expect(db.transaction(tx => tx.insert(entryBoosts).values({ authorId: existingId, body, entryId: existingPostId })))
        .rejects.toMatchObject({ cause: { constraint: 'entry_boosts_body_check' } })

      await expect(db.transaction(tx => tx.insert(commentBoosts).values({ authorId: existingId, body, commentId: oldRoot })))
        .rejects.toMatchObject({ cause: { constraint: 'comment_boosts_body_check' } })
    }
  })

  it('checks both parents and physically removes only the specified Boost', async () => {
    const posts = new PostsRepository(db)
    const roles = { getRole: async () => 'admin' as const }
    const comments = new CommentsService(new CommentsRepository(db), roles)
    const storage = new ThrottlerStorageService()
    const boosts = new BoostsService(new BoostsRepository(db), roles, new BoostRateLimit(storage))
    const id = randomUUID()
    const otherId = randomUUID()
    const post = { authorId: existingId, categoryId, publishedAt: new Date(), status: 'published' as const, title: 'Boosts' }

    await db.insert(entries).values([{ ...post, id }, { ...post, id: otherId }])
    const root = await comments.create(existingId, id, { body: 'Root' })
    const reply = await comments.create(existingId, id, { body: 'Reply', replyToId: root.id })
    const target = { commentId: root.id, id }
    const hidden = async (parent: { commentId?: string, id: string }) => {
      await expect(boosts.list(parent, { limit: 5 })).rejects.toMatchObject({ status: 404 })
      await expect(boosts.get(missingId, parent)).rejects.toMatchObject({ status: 404 })
      await expect(boosts.put(missingId, parent, 'No')).rejects.toMatchObject({ status: 404 })
      await expect(boosts.withdraw(missingId, parent)).rejects.toMatchObject({ status: 404 })
    }

    await hidden({ commentId: reply.id, id })
    await hidden({ commentId: root.id, id: otherId })
    await hidden({ id: existingPostId })

    const before = await posts.getById(id)
    const direct = await boosts.put(existingId, { id }, '🔥'.repeat(16))
    const original = await boosts.put(existingId, target, 'First')

    expect(await boosts.put(existingId, target, 'First')).toEqual(original)
    expect(await boosts.get(existingId, target)).toEqual(original)
    expect(await boosts.withdraw(existingId, target)).toEqual({ removed: true })
    expect(await boosts.withdraw(existingId, target)).toEqual({ removed: false })
    const again = await boosts.put(existingId, target, 'Again')

    expect(again.id).not.toBe(original.id)
    await expect(boosts.delete(missingId, target, original.id)).rejects.toMatchObject({ status: 404 })
    await expect(boosts.delete(missingId, { id: otherId }, direct.id)).rejects.toMatchObject({ status: 404 })
    expect(await boosts.delete(missingId, target, again.id)).toEqual({ id: again.id })
    await expect(boosts.delete(missingId, target, again.id)).rejects.toMatchObject({ status: 404 })
    expect(await db.select().from(commentBoosts).where(eq(commentBoosts.commentId, root.id))).toEqual([])
    const remaining = await boosts.put(missingId, target, 'Kept')

    expect(await posts.getById(id)).toEqual({ ...before, boostCount: 1 })
    expect((await comments.list(id, { limit: 5 })).items[0]).toMatchObject({
      boostCount: 1, boostPreview: [remaining], replyCount: 1, updatedAt: root.updatedAt, viewerBoost: null,
    })

    await db.update(entryComments).set({ deletedAt: new Date() }).where(eq(entryComments.id, root.id))
    await hidden(target)
    expect(await boosts.get(existingId, { id })).toEqual(direct)
    await db.update(entryComments).set({ deletedAt: null }).where(eq(entryComments.id, root.id))
    await posts.delete(id)
    await hidden(target)
    await hidden({ id })
    await db.update(entries).set({ deletedAt: null }).where(eq(entries.id, id))
    expect(await boosts.get(existingId, target)).toBeNull()
    expect(await boosts.get(missingId, target)).toEqual(remaining)
    await db.delete(entries).where(eq(entries.id, id))
    expect(await db.select().from(commentBoosts).where(eq(commentBoosts.id, remaining.id))).toEqual([])
    expect(await db.select().from(entryBoosts).where(eq(entryBoosts.id, direct.id))).toEqual([])
    storage.onApplicationShutdown()
  })

  it('keeps the original cursor boundary if the post is edited or removed', async () => {
    const authorId = randomUUID()
    const anchor = randomUUID()
    const older = randomUUID()
    const post = { authorId, title: 'Changing posts' }
    const service = new AuthorPostsService(new PostsRepository(db), { getRole: async () => undefined })

    await db.insert(authUser).values({ email: 'cursor@example.com', id: authorId, name: 'Test' })
    await db.insert(entries).values([
      { ...post, id: anchor, updatedAt: new Date('2026-01-02') },
      { ...post, id: older, updatedAt: new Date('2026-01-01') },
    ])

    const { nextCursor } = await service.listMine(authorId, 1)

    expect(nextCursor).toBeTruthy()
    const nextPage = () => service.listMine(authorId, 2, nextCursor ?? undefined)

    await db.insert(entries).values({ ...post, updatedAt: new Date('2026-01-03') })
    await db.update(entries).set({ updatedAt: new Date('2026-01-04') }).where(eq(entries.id, anchor))
    expect((await nextPage()).items.map(item => item.id)).toEqual([older])

    await db.delete(entries).where(eq(entries.id, anchor))
    expect((await nextPage()).items.map(item => item.id)).toEqual([older])
  })
})

describe.skipIf(!connectionString)('concurrent Boost writes', () => {
  let db: Database
  let boosts: BoostsService
  let queries = 0
  const roles = { getRole: async () => 'owner' as const }
  const authors = Array.from({ length: 311 }, () => randomUUID())
  const authorId = authors[0]!
  const id = randomUUID()
  const other = randomUUID()
  const commentId = randomUUID()
  const otherRoot = randomUUID()

  // A rollback-only transaction cannot share its uncommitted fixtures with other connections.
  aroundAll(async (runSuite) => {
    const control = new Client({ connectionString })
    const name = 'boost_test_' + randomUUID().replaceAll('-', '')
    const url = new URL(connectionString!)

    url.pathname = '/' + name
    const pool = new Pool({ connectionString: url.href, max: 10 })
    const storage = new ThrottlerStorageService()

    await control.connect()

    try {
      await control.query(`create database "${name}"`)

      try {
        db = drizzle(pool, {
          logger: { logQuery: () => { queries++ } },
          schema,
        })

        await migrate(db, { migrationsFolder: './drizzle' })
        boosts = new BoostsService(new BoostsRepository(db), roles, new BoostRateLimit(storage))
        await runSuite()
      }
      finally {
        storage.onApplicationShutdown()
        await pool.end()
        await control.query(`drop database "${name}"`)
      }
    }
    finally {
      await control.end()
    }
  }, 30000)

  beforeAll(async () => {
    const [category] = await db.select().from(categories).where(eq(categories.isActive, true))
    const post = { authorId, categoryId: category!.id, publishedAt: new Date(), status: 'published' as const, title: 'Live' }

    await db.insert(authUser).values(authors.map(userId => ({ email: userId + '@example.com', id: userId, name: 'A' })))
    await db.insert(entries).values([{ ...post, id }, { ...post, id: other }])
    await db.insert(entryComments).values([commentId, otherRoot].map(rootId => ({
      authorId, body: 'Root', entryId: id, id: rootId,
    })))
  })

  it.each(['post', 'comment'])('serializes retries and enforces one last slot per %s', async (kind) => {
    const target = kind === 'post' ? { id } : { commentId, id }
    const independent = kind === 'post' ? { id: other } : { commentId: otherRoot, id }
    const retryUser = authors[kind === 'post' ? 309 : 310]!
    const retries = await Promise.all(Array.from({ length: 10 }, () => boosts.put(retryUser, independent, 'Same')))

    expect(new Set(retries.map(item => item.id)).size).toBe(1)
    expect((await boosts.list(independent, { limit: 50 })).items).toHaveLength(1)
    const seeds = authors.slice(0, 299).map((userId, index) => ({
      authorId: userId, body: 'Seed', createdAt: new Date('2026-01-01'),
      id: '00000000-0000-4000-8000-' + (index + 1).toString().padStart(12, '0'),
    }))

    if (kind === 'post') {
      await db.insert(entryBoosts).values(seeds.map(seed => ({ ...seed, entryId: id })))
    }
    else {
      await db.insert(commentBoosts).values(seeds.map(seed => ({ ...seed, commentId })))
    }

    const total = () => kind === 'post'
      ? db.$count(entryBoosts, eq(entryBoosts.entryId, id))
      : db.$count(commentBoosts, eq(commentBoosts.commentId, commentId))
    const racers = authors.slice(299, 309)
    const results = await Promise.allSettled(racers.map(userId => boosts.put(userId, target, 'New')))
    const failures = results.filter(result => result.status === 'rejected')
    const full = { code: 'BOOST_LIMIT_REACHED', status: 409 }

    expect(failures).toHaveLength(9)

    for (const failure of failures) {
      expect(failure.reason).toMatchObject(full)
    }
    expect(await total()).toBe(300)
    expect((await boosts.list(independent, { limit: 10 })).items).toHaveLength(1)

    const first = await boosts.list(target, { limit: 10 })
    const edited = await boosts.put(authorId, target, 'Edited')

    expect(edited.id).toBe(seeds[0]!.id)
    expect(edited.createdAt).toBe(seeds[0]!.createdAt.toISOString())
    expect(await boosts.list(target, { limit: 10 })).toEqual(first)
    const publicPosts = new PublicPostsService(new PostsRepository(db))
    const comments = new CommentsService(new CommentsRepository(db), roles)
    const post = await publicPosts.getPublicDetail(id)
    const threads = await comments.list(id, { limit: 2 }, authorId)
    const thread = threads.items.find(item => item.id === commentId)!
    const preview = kind === 'post' ? post : thread
    const size = kind === 'post' ? 8 : 3

    expect(preview.boostCount).toBe(300)
    expect(preview.boostPreview).toEqual(first.items.slice(0, size))
    expect(preview.boostsNextCursor).toBeTruthy()
    expect(post).not.toHaveProperty('viewerBoost')

    if (kind === 'comment') {
      expect(thread.viewerBoost).toEqual(edited)
      expect(thread.repliesNextCursor).toBeNull()
      expect(threads.items.find(item => item.id === otherRoot)?.boostCount).toBe(1)
      expect((await comments.list(id, { limit: 2 })).items.every(item => item.viewerBoost === null)).toBe(true)
    }
    const next = await boosts.list(target, { cursor: preview.boostsNextCursor!, limit: 2 })

    expect(next.items).toEqual(first.items.slice(size, size + 2))
    await expect(boosts.list(independent, { cursor: preview.boostsNextCursor!, limit: 2 })).rejects.toMatchObject({ status: 400 })
    expect(await boosts.withdraw(authorId, target)).toEqual({ removed: true })
    expect(await total()).toBe(299)
    const losers = racers.filter((_, index) => results[index]?.status === 'rejected')
    const replacement = await boosts.put(losers[0]!, target, 'Replacement')

    await expect(boosts.put(losers[1]!, target, 'Extra')).rejects.toMatchObject(full)
    expect(await boosts.delete(authorId, target, replacement.id)).toEqual({ id: replacement.id })
    expect(await total()).toBe(299)
    await boosts.put(losers[1]!, target, 'Replacement')
    expect(await total()).toBe(300)
  }, 15000)

  it('loads replies, Boost previews and viewer state in constant queries per page', async () => {
    const comments = new CommentsService(new CommentsRepository(db), roles)
    const roots = Array.from({ length: 20 }, () => ({
      authorId, body: 'Root', entryId: other, id: randomUUID(),
    }))

    await db.insert(entryComments).values(roots)
    await db.insert(commentBoosts).values(roots.map(root => ({ authorId, body: 'Hi', commentId: root.id })))

    for (const limit of [1, 20]) {
      queries = 0
      const page = await comments.list(other, { limit }, authorId)

      expect(queries).toBe(4)
      expect(page.items).toHaveLength(limit)

      for (const item of page.items) {
        expect(item.boostCount).toBe(1)
        expect(item.viewerBoost?.body).toBe('Hi')
        expect(item.boostPreview).toEqual([item.viewerBoost])
        expect(item.boostsNextCursor).toBeNull()
      }
    }
  })

  it('cascades account deletion across both types of Boost', async () => {
    const userId = randomUUID()

    await db.insert(authUser).values({ email: userId + '@example.com', id: userId, name: 'Temporary' })
    await boosts.put(userId, { id: other }, 'Post')
    await boosts.put(userId, { commentId: otherRoot, id }, 'Comment')
    expect(await db.$count(entryBoosts, eq(entryBoosts.authorId, userId))).toBe(1)
    expect(await db.$count(commentBoosts, eq(commentBoosts.authorId, userId))).toBe(1)
    await db.delete(authUser).where(eq(authUser.id, userId))
    expect(await db.$count(entryBoosts, eq(entryBoosts.authorId, userId))).toBe(0)
    expect(await db.$count(commentBoosts, eq(commentBoosts.authorId, userId))).toBe(0)
  })
})
