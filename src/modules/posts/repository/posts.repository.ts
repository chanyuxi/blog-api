import type {
  AuthorPostsRepositoryPort,
  PostAuthorListCursor,
  PostCreateInput,
  PostPublishedListCursor,
  PostRenderInput,
  PostUpdatePatch,
  PublicPostsRepositoryPort,
} from '../types'
import type { BlogDatabase } from '@/db/index'

import { Inject, Injectable } from '@nestjs/common'
import { and, eq, isNull, sql } from 'drizzle-orm'

import { DATABASE } from '@/db/database.module'
import { entries } from '@/db/schema/app'

import { encodeAuthorCursor, encodePublishedCursor } from '../pagination'

import {
  decrementAuthorQuota,
  incrementAuthorQuota,
  lockAuthorQuota,
  syncTags,
  upsertRender,
} from './mutations'
import { mapDetail, mapEditor, mapSummary } from './projection'
import {
  matchesVersion,
  selectByAuthor,
  selectDetail,
  selectEditor,
  selectExistingSlugs,
  selectPublished,
} from './queries'

@Injectable()
export class PostsRepository
implements AuthorPostsRepositoryPort, PublicPostsRepositoryPort {
  constructor(@Inject(DATABASE) private readonly db: BlogDatabase) {}

  async create(input: PostCreateInput, limit: number) {
    return this.db.transaction(async (tx) => {
      const { render, tags: tagNames, ...entryInput } = input
      const entryCount = await lockAuthorQuota(tx, entryInput.authorId)

      if (entryCount >= limit) {
        return undefined
      }

      const [entry] = await tx.insert(entries).values(entryInput).returning()

      if (!entry) {
        throw new Error('Entry insert returned no row')
      }

      await upsertRender(tx, entry.id, render)
      await syncTags(tx, entry.id, tagNames)
      await incrementAuthorQuota(tx, entryInput.authorId)

      return entry
    })
  }

  async delete(id: string) {
    await this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(entries)
        .set({
          deletedAt: sql`now()`,
          version: sql`${entries.version} + 1`,
        })
        .where(and(eq(entries.id, id), isNull(entries.deletedAt)))
        .returning({ authorId: entries.authorId })

      if (!deleted) {
        return
      }

      await decrementAuthorQuota(tx, deleted.authorId)
    })
  }

  async findExistingSlugs(slugs: string[], excludeId?: string) {
    if (slugs.length === 0) {
      return []
    }

    const rows = await selectExistingSlugs(this.db, slugs, excludeId)

    return rows.map(row => row.slug)
  }

  async getById(id: string) {
    const [post] = await selectEditor(this.db, id)

    return post ? mapEditor(post) : undefined
  }

  async getBySlug(slug: string) {
    const [post] = await selectDetail(this.db, slug)

    return post ? mapDetail(post) : undefined
  }

  async listByAuthor(
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) {
    const rows = await selectByAuthor(this.db, authorId, limit, after)
    const hasMore = rows.length > limit
    const items = (hasMore ? rows.slice(0, limit) : rows).map(mapSummary)
    const last = items.at(-1)

    return {
      items,
      nextCursor:
        hasMore && last ? encodeAuthorCursor(last.updatedAt, last.id) : null,
    }
  }

  async listPublished(
    limit: number,
    after: PostPublishedListCursor | undefined,
    search: string,
  ) {
    const rows = await selectPublished(this.db, limit, after, search)
    const hasMore = rows.length > limit
    const items = (hasMore ? rows.slice(0, limit) : rows).map(mapSummary)
    const last = items.at(-1)

    return {
      items,
      nextCursor:
        hasMore && last && last.publishedAt
          ? encodePublishedCursor(last.publishedAt, last.createdAt, last.id)
          : null,
    }
  }

  async publish(
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) {
    const [post] = await this.db
      .update(entries)
      .set({
        ...(editedBy === undefined ? {} : { lastEditedBy: editedBy }),
        publishedAt,
        status: 'published',
        version: sql`${entries.version} + 1`,
      })
      .where(matchesVersion(id, expectedVersion))
      .returning()

    return post
  }

  async update(
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) {
    return this.db.transaction(async (tx) => {
      const { render, tags: tagNames, ...entryPatch } = patch
      const [post] = await tx
        .update(entries)
        .set({
          ...entryPatch,
          ...(editedBy === undefined ? {} : { lastEditedBy: editedBy }),
          version: sql`${entries.version} + 1`,
        })
        .where(matchesVersion(id, expectedVersion))
        .returning()

      if (!post) {
        return undefined
      }

      if (render) {
        await upsertRender(tx, id, render)
      }

      if (tagNames !== undefined) {
        await syncTags(tx, id, tagNames)
      }

      return post
    })
  }

  async updateCompiled(
    id: string,
    render: PostRenderInput,
    expectedVersion: number,
  ) {
    await this.db.transaction(async (tx) => {
      // Share-lock the entry row so a concurrent content write cannot commit
      // between the version check and replacing the render cache.
      const [entry] = await tx
        .select({ id: entries.id })
        .from(entries)
        .where(matchesVersion(id, expectedVersion))
        .for('share')

      if (!entry) {
        return
      }

      await upsertRender(tx, id, render)
    })
  }
}
