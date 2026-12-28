import type {
  PostAuthorListCursor,
  PostCreateInput,
  PostPublishedListCursor,
  PostRenderInput,
  PostsRepositoryPort,
  PostUpdatePatch,
} from './posts.types'
import type { BlogDatabase } from '@/db/index'

import { Inject, Injectable } from '@nestjs/common'
import { and, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'

import { DATABASE } from '@/db/database.module'
import { entries, entryRenders, profiles } from '@/db/schema/app'

import {
  decrementAuthorQuota,
  incrementAuthorQuota,
  lockAuthorQuota,
  syncTags,
  upsertRender,
} from './posts.mutations'
import {
  authorCursorCondition,
  encodeAuthorCursor,
  encodePublishedCursor,
  publishedCursorCondition,
  publishedSearchCondition,
} from './posts.pagination'
import {
  detailColumns,
  editorColumns,
  mapDetail,
  mapEditor,
  mapSummary,
  summaryColumns,
} from './posts.projection'

@Injectable()
export class PostsRepository implements PostsRepositoryPort {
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

    const rows = await this.db
      .select({ slug: entries.slug })
      .from(entries)
      .where(
        and(
          isNull(entries.deletedAt),
          excludeId === undefined
            ? inArray(entries.slug, slugs)
            : and(inArray(entries.slug, slugs), ne(entries.id, excludeId)),
        ),
      )

    return rows.map(row => row.slug)
  }

  async getById(id: string) {
    const [post] = await this.db
      .select(editorColumns)
      .from(entries)
      .leftJoin(profiles, eq(entries.authorId, profiles.userId))
      .leftJoin(entryRenders, eq(entryRenders.entryId, entries.id))
      .where(
        and(
          eq(entries.id, id),
          eq(entries.kind, 'post'),
          isNull(entries.deletedAt),
        ),
      )
      .limit(1)

    return post ? mapEditor(post) : undefined
  }

  async getBySlug(slug: string) {
    const [post] = await this.db
      .select(detailColumns)
      .from(entries)
      .leftJoin(profiles, eq(entries.authorId, profiles.userId))
      .leftJoin(entryRenders, eq(entryRenders.entryId, entries.id))
      .where(
        and(
          eq(entries.slug, slug),
          eq(entries.kind, 'post'),
          isNull(entries.deletedAt),
        ),
      )
      .limit(1)

    return post ? mapDetail(post) : undefined
  }

  async listByAuthor(
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) {
    const rows = await this.db
      .select(summaryColumns)
      .from(entries)
      .leftJoin(profiles, eq(entries.authorId, profiles.userId))
      .where(
        and(
          eq(entries.kind, 'post'),
          eq(entries.authorId, authorId),
          isNull(entries.deletedAt),
          authorCursorCondition(after),
        ),
      )
      .orderBy(desc(entries.updatedAt), desc(entries.id))
      .limit(limit + 1)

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
    const rows = await this.db
      .select(summaryColumns)
      .from(entries)
      .leftJoin(profiles, eq(entries.authorId, profiles.userId))
      .where(
        and(
          eq(entries.kind, 'post'),
          eq(entries.status, 'published'),
          isNull(entries.deletedAt),
          publishedSearchCondition(search),
          publishedCursorCondition(after),
        ),
      )
      .orderBy(
        desc(entries.publishedAt),
        desc(entries.createdAt),
        desc(entries.id),
      )
      .limit(limit + 1)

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
      .where(
        and(
          eq(entries.id, id),
          eq(entries.kind, 'post'),
          eq(entries.version, expectedVersion),
          isNull(entries.deletedAt),
        ),
      )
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
        .where(
          and(
            eq(entries.id, id),
            eq(entries.kind, 'post'),
            eq(entries.version, expectedVersion),
            isNull(entries.deletedAt),
          ),
        )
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
        .where(
          and(
            eq(entries.id, id),
            eq(entries.kind, 'post'),
            eq(entries.version, expectedVersion),
            isNull(entries.deletedAt),
          ),
        )
        .for('share')

      if (!entry) {
        return
      }

      await upsertRender(tx, id, render)
    })
  }
}
