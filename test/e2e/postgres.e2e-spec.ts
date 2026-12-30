import type { Database } from '@/db'

import { randomUUID } from 'node:crypto'
import process from 'node:process'

import { eq, sql, TransactionRollbackError } from 'drizzle-orm'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import { aroundAll, beforeAll, describe, expect, it } from 'vitest'

import { schema } from '@/db/drizzle-schema'
import { entries, entryComments, profiles, SITE_COUNTER_NAMES, siteCounters } from '@/db/schema/app'
import { authUser } from '@/db/schema/auth'
import { CommentsRepository } from '@/modules/interactions/repository/comments'
import { isPublishedPost } from '@/modules/interactions/repository/sql/queries'
import { CommentsService } from '@/modules/interactions/services/comments'
import { PostsRepository } from '@/modules/posts/repository/repository'
import { AuthorPostsService } from '@/modules/posts/services/author'
import { PublicPostsService } from '@/modules/posts/services/public'
import { selectProfile } from '@/modules/user-profiles/repository/sql/queries'

const connectionString = process.env.TEST_DATABASE_URL

describe.skipIf(!connectionString)('PostgreSQL migrations', () => {
  const client = new Client({ connectionString })
  let db: Database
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
        await db.insert(entries).values({
          authorId: existingId,
          id: existingPostId,
          title: 'Before the entry kind migration',
        })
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
  }, 30000)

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
      { ...post, id, publishedAt: new Date(), status: 'published' },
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
    const post = { authorId: existingId, publishedAt: new Date(), status: 'published' as const, title: 'Comments' }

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
      authorId, id: entryId, publishedAt: new Date(), status: 'published', title: 'Paged replies',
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
      (cursor?: string) => publicPosts.listPublished(1, cursor, title),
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
