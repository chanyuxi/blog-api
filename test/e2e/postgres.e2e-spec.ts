import { randomUUID } from 'node:crypto'
import process from 'node:process'

import { eq, sql } from 'drizzle-orm'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { schema } from '@/db/drizzle-schema'
import { entries, entryComments, profiles } from '@/db/schema/app'
import { authUser } from '@/db/schema/auth'
import { CommentsRepository } from '@/modules/interactions/comments/repository'
import { CommentsService } from '@/modules/interactions/comments/service'
import { isPublishedPost } from '@/modules/interactions/sql/queries'
import { AuthorPostsService } from '@/modules/posts/author/service'
import { PublicPostsService } from '@/modules/posts/public/service'
import { PostsRepository } from '@/modules/posts/repository'
import { selectProfile } from '@/modules/user-profiles/sql/queries'

const connectionString = process.env.TEST_DATABASE_URL

describe.skipIf(!connectionString)('PostgreSQL migrations', () => {
  const client = new Client({ connectionString })
  const db = drizzle(client, { schema })
  const existingId = randomUUID()
  const missingId = randomUUID()

  beforeAll(async () => {
    await client.connect()
    await client.query('BEGIN')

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

      for (const statement of migration.sql) {
        await client.query(statement)
      }
    }
  }, 30000)

  afterAll(async () => {
    try {
      await client.query('ROLLBACK')
    }
    finally {
      await client.end()
    }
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

    expect(await posts.getDetailById(id)).toMatchObject({ id, status: 'published' })
    expect(await isPublishedPost(db, id)).toBe(true)
    expect(await isPublishedPost(db, draftId)).toBe(false)

    await db.update(entries).set({ deletedAt: new Date() }).where(eq(entries.id, id))
    expect(await posts.getDetailById(id)).toBeUndefined()
    expect(await isPublishedPost(db, id)).toBe(false)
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
