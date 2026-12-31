import type { CommentCursor } from '../../../comments/interface'
import type { Database, DatabaseExecutor, Transaction } from '@/db'

import { COMMENT_REPLY_PREVIEW_SIZE } from '@chanyuxi/blog-contracts/interactions'
import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'

import { commentLikes, entries, entryComments, profiles } from '@/db/schema/app'
import { ascendingPage, descendingPage } from '@/shared/pagination/condition'

import { commentCursor } from '../../../comments/pagination'
import { publishedPostCondition } from '../queries'

// Lock the root before the target, in the same order used by thread deletion.
export function lockActiveComment(tx: Transaction, entryId: string, commentId: string) {
  const root = alias(entryComments, 'root')

  return tx
    .select({ id: entryComments.id, rootId: root.id })
    .from(root)
    .innerJoin(entryComments, eq(root.id, sql`coalesce(${entryComments.rootId}, ${entryComments.id})`))
    .where(and(
      eq(entryComments.id, commentId),
      eq(entryComments.entryId, entryId),
      isNull(entryComments.deletedAt),
      eq(root.entryId, entryId),
      isNull(root.rootId),
      isNull(root.deletedAt),
    ))
    .for('share')
}

export function selectActiveRoot(db: DatabaseExecutor, entryId: string, rootId: string) {
  return db
    .select({ id: entryComments.id })
    .from(entryComments)
    .where(and(
      eq(entryComments.id, rootId),
      eq(entryComments.entryId, entryId),
      isNull(entryComments.rootId),
      isNull(entryComments.deletedAt),
    ))
}

export function selectCommentById(db: DatabaseExecutor, commentId: string) {
  return selectComments(db)
    .where(eq(entryComments.id, commentId))
    .limit(1)
}

export function selectCommentLikeCount(db: DatabaseExecutor, commentId: string) {
  return db.select({ likeCount: count() })
    .from(commentLikes)
    .where(eq(commentLikes.commentId, commentId))
}

export function selectReplies(
  db: Database,
  entryId: string,
  rootId: string,
  limit: number,
  after?: CommentCursor,
  viewerId?: string,
) {
  const page = ascendingPage(commentCursor.keys, entryComments, after)

  return selectComments(db, viewerId)
    .where(and(
      eq(entryComments.entryId, entryId),
      eq(entryComments.rootId, rootId),
      isNull(entryComments.deletedAt),
      page.condition,
    ))
    .orderBy(...page.orderBy)
    .limit(limit)
}

export function selectReplyPreviews(
  db: Database,
  entryId: string,
  rootIds: string[],
  viewerId?: string,
) {
  // Apply the limit per root before joining profiles and counting likes.
  const root = alias(entryComments, 'root')
  const preview = db.select({ id: entryComments.id })
    .from(entryComments)
    .where(and(
      eq(entryComments.entryId, entryId),
      eq(entryComments.rootId, root.id),
      isNull(entryComments.deletedAt),
    ))
    .orderBy(asc(entryComments.createdAt), asc(entryComments.id))
    .limit(COMMENT_REPLY_PREVIEW_SIZE)
    .as('preview')

  const ids = db.select({ id: preview.id })
    .from(root)
    .innerJoinLateral(preview, sql`true`)
    .where(and(inArray(root.id, rootIds), isNull(root.deletedAt)))

  return selectComments(db, viewerId)
    .where(inArray(entryComments.id, ids))
    .orderBy(asc(entryComments.createdAt), asc(entryComments.id))
}

export function selectTopLevelComments(
  db: Database,
  entryId: string,
  limit: number,
  after?: CommentCursor,
  viewerId?: string,
) {
  const page = descendingPage(commentCursor.keys, entryComments, after)

  return db
    .select({
      ...commentColumns(viewerId),
      boostCount: sql`(
        select count(*) from app.comment_boosts b
        where b.comment_id = ${entryComments.id}
      )`.mapWith(Number),
      replyCount: sql`(
        select count(*) from app.entry_comments r
        where r.root_id = ${entryComments.id} and r.deleted_at is null
      )`.mapWith(Number),
      replyTo: sql<null>`null`,
    })
    .from(entryComments)
    .innerJoin(entries, eq(entries.id, entryComments.entryId))
    .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
    .where(and(
      publishedPostCondition(entryId),
      eq(entryComments.entryId, entryId),
      isNull(entryComments.rootId),
      isNull(entryComments.deletedAt),
      page.condition,
    ))
    .orderBy(...page.orderBy)
    .limit(limit)
}

function commentColumns(viewerId?: string) {
  return {
    author: {
      avatarUrl: profiles.avatarUrl,
      displayName: profiles.displayName,
      id: entryComments.authorId,
    },
    body: entryComments.body,
    createdAt: entryComments.createdAt,
    deletedAt: entryComments.deletedAt,
    entryId: entryComments.entryId,
    id: entryComments.id,
    likeCount: sql`(
      select count(*) from app.comment_likes cl
      where cl.comment_id = ${entryComments.id}
    )`.mapWith(Number),
    liked: viewerId
      ? sql<boolean>`exists (
          select 1 from app.comment_likes cl
          where cl.comment_id = ${entryComments.id} and cl.user_id = ${viewerId}
        )`
      : sql<boolean>`false`,
    rootId: entryComments.rootId,
    updatedAt: entryComments.updatedAt,
  }
}

function selectComments(db: DatabaseExecutor, viewerId?: string) {
  const target = db
    .select({
      authorId: entryComments.authorId,
      avatarUrl: profiles.avatarUrl,
      displayName: profiles.displayName,
      entryId: entryComments.entryId,
      id: entryComments.id,
    })
    .from(entryComments)
    .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
    .where(isNull(entryComments.deletedAt))
    .as('target')

  return db
    .select({
      ...commentColumns(viewerId),
      replyTo: {
        authorId: target.authorId,
        avatarUrl: target.avatarUrl,
        displayName: target.displayName,
        id: target.id,
      },
    })
    .from(entryComments)
    .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
    .leftJoin(target, and(
      eq(target.id, entryComments.replyToId),
      eq(target.entryId, entryComments.entryId),
    ))
}
