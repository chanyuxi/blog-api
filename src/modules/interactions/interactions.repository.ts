import type { BlogDatabase } from '@/db/index'

import { Inject, Injectable } from '@nestjs/common'
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from 'drizzle-orm'

import { DATABASE } from '@/db/database.module'
import { entries, entryComments, entryLikes, profiles } from '@/db/schema/app'

export interface CommentAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface CommentCreateInput {
  authorId: string
  body: string
  entryId: string
  parentId: null | string
}

export interface CommentCursor {
  createdAt: Date
  id: string
}

export interface CommentRecord {
  author: CommentAuthorRecord
  authorId: string
  body: string
  createdAt: Date
  deletedAt: Date | null
  entryId: string
  id: string
  parentId: null | string
  updatedAt: Date
}

export interface InteractionsRepositoryPort {
  addLike: (entryId: string, userId: string) => Promise<void>
  countLikes: (entryId: string) => Promise<number>
  createComment: (input: CommentCreateInput) => Promise<string>
  findActiveRootComment: (
    entryId: string,
    commentId: string,
  ) => Promise<{ id: string } | undefined>

  findPublishedEntryIdBySlug: (slug: string) => Promise<string | undefined>
  getCommentById: (commentId: string) => Promise<CommentRecord | undefined>
  hasLike: (entryId: string, userId: string) => Promise<boolean>

  listReplies: (
    entryId: string,
    parentIds: string[],
  ) => Promise<CommentRecord[]>

  listTopLevelComments: (
    entryId: string,
    limit: number,
    after?: CommentCursor,
  ) => Promise<CommentRecord[]>

  removeLike: (entryId: string, userId: string) => Promise<void>
  softDeleteComment: (entryId: string, commentId: string) => Promise<void>
}

interface CommentRow {
  authorAvatarUrl: null | string
  authorDisplayName: null | string
  authorId: string
  body: string
  createdAt: Date
  deletedAt: Date | null
  entryId: string
  id: string
  parentId: null | string
  updatedAt: Date
}

const commentColumns = {
  authorAvatarUrl: profiles.avatarUrl,
  authorDisplayName: profiles.displayName,
  authorId: entryComments.authorId,
  body: entryComments.body,
  createdAt: entryComments.createdAt,
  deletedAt: entryComments.deletedAt,
  entryId: entryComments.entryId,
  id: entryComments.id,
  parentId: entryComments.parentId,
  updatedAt: entryComments.updatedAt,
}

@Injectable()
export class InteractionsRepository implements InteractionsRepositoryPort {
  constructor(@Inject(DATABASE) private readonly db: BlogDatabase) {}

  async addLike(entryId: string, userId: string) {
    await this.db
      .insert(entryLikes)
      .values({ entryId, userId })
      .onConflictDoNothing({ target: [entryLikes.userId, entryLikes.entryId] })
  }

  async countLikes(entryId: string) {
    const [row] = await this.db
      .select({ value: sql<number>`count(*)::int` })
      .from(entryLikes)
      .where(eq(entryLikes.entryId, entryId))

    return Number(row?.value ?? 0)
  }

  async createComment(input: CommentCreateInput) {
    const [created] = await this.db
      .insert(entryComments)
      .values(input)
      .returning({ id: entryComments.id })

    if (!created) {
      throw new Error('Comment insert returned no row')
    }

    return created.id
  }

  async findActiveRootComment(entryId: string, commentId: string) {
    const [comment] = await this.db
      .select({ id: entryComments.id })
      .from(entryComments)
      .where(
        and(
          eq(entryComments.id, commentId),
          eq(entryComments.entryId, entryId),
          isNull(entryComments.parentId),
          isNull(entryComments.deletedAt),
        ),
      )
      .limit(1)

    return comment
  }

  async findPublishedEntryIdBySlug(slug: string) {
    const [entry] = await this.db
      .select({ id: entries.id })
      .from(entries)
      .where(
        and(
          eq(entries.slug, slug),
          eq(entries.kind, 'post'),
          eq(entries.status, 'published'),
          isNull(entries.deletedAt),
        ),
      )
      .limit(1)

    return entry?.id
  }

  async getCommentById(commentId: string) {
    const [comment] = await this.db
      .select(commentColumns)
      .from(entryComments)
      .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
      .where(eq(entryComments.id, commentId))
      .limit(1)

    return comment ? mapComment(comment) : undefined
  }

  async hasLike(entryId: string, userId: string) {
    const [like] = await this.db
      .select({ userId: entryLikes.userId })
      .from(entryLikes)
      .where(
        and(
          eq(entryLikes.entryId, entryId),
          eq(entryLikes.userId, userId),
        ),
      )
      .limit(1)

    return like !== undefined
  }

  async listReplies(entryId: string, parentIds: string[]) {
    if (parentIds.length === 0) {
      return []
    }

    const rows = await this.db
      .select(commentColumns)
      .from(entryComments)
      .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
      .where(
        and(
          eq(entryComments.entryId, entryId),
          inArray(entryComments.parentId, parentIds),
          isNull(entryComments.deletedAt),
        ),
      )
      .orderBy(asc(entryComments.createdAt), asc(entryComments.id))

    return rows.map(mapComment)
  }

  async listTopLevelComments(
    entryId: string,
    limit: number,
    after?: CommentCursor,
  ) {
    const cursorFilter = after
      ? or(
          lt(entryComments.createdAt, after.createdAt),
          and(
            eq(entryComments.createdAt, after.createdAt),
            lt(entryComments.id, after.id),
          ),
        )
      : undefined

    const rows = await this.db
      .select(commentColumns)
      .from(entryComments)
      .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
      .where(
        and(
          eq(entryComments.entryId, entryId),
          isNull(entryComments.parentId),
          isNull(entryComments.deletedAt),
          cursorFilter,
        ),
      )
      .orderBy(desc(entryComments.createdAt), desc(entryComments.id))
      .limit(limit)

    return rows.map(mapComment)
  }

  async removeLike(entryId: string, userId: string) {
    await this.db
      .delete(entryLikes)
      .where(
        and(
          eq(entryLikes.entryId, entryId),
          eq(entryLikes.userId, userId),
        ),
      )
  }

  async softDeleteComment(entryId: string, commentId: string) {
    await this.db.transaction(async (tx) => {
      await tx
        .update(entryComments)
        .set({ deletedAt: sql`now()` })
        .where(
          and(
            eq(entryComments.entryId, entryId),
            eq(entryComments.id, commentId),
            isNull(entryComments.deletedAt),
          ),
        )

      // Replies are one level deep, so removing a root comment hides the
      // whole visible thread without leaving orphaned replies.
      await tx
        .update(entryComments)
        .set({ deletedAt: sql`now()` })
        .where(
          and(
            eq(entryComments.entryId, entryId),
            eq(entryComments.parentId, commentId),
            isNull(entryComments.deletedAt),
          ),
        )
    })
  }
}

function mapComment(row: CommentRow): CommentRecord {
  return {
    author: {
      avatarUrl: row.authorAvatarUrl,
      displayName: row.authorDisplayName,
      id: row.authorId,
    },
    authorId: row.authorId,
    body: row.body,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
    entryId: row.entryId,
    id: row.id,
    parentId: row.parentId,
    updatedAt: row.updatedAt,
  }
}
