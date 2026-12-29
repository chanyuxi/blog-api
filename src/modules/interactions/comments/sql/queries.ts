import type { CommentCursor } from '../interface'
import type { Database } from '@/db'

import { and, asc, eq, inArray, isNull } from 'drizzle-orm'

import { entryComments, profiles } from '@/db/schema/app'
import { descendingPage } from '@/shared/pagination/condition'

import { commentCursor } from '../pagination'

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

export function selectActiveRoot(
  db: Database,
  entryId: string,
  commentId: string,
) {
  return db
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
}

export function selectCommentById(db: Database, commentId: string) {
  return db
    .select(commentColumns)
    .from(entryComments)
    .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
    .where(eq(entryComments.id, commentId))
    .limit(1)
}

export function selectReplies(
  db: Database,
  entryId: string,
  parentIds: string[],
) {
  return db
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
}

export function selectTopLevelComments(
  db: Database,
  entryId: string,
  limit: number,
  after?: CommentCursor,
) {
  const page = descendingPage(commentCursor.keys, entryComments, after)

  return db
    .select(commentColumns)
    .from(entryComments)
    .leftJoin(profiles, eq(entryComments.authorId, profiles.userId))
    .where(
      and(
        eq(entryComments.entryId, entryId),
        isNull(entryComments.parentId),
        isNull(entryComments.deletedAt),
        page.condition,
      ),
    )
    .orderBy(...page.orderBy)
    .limit(limit)
}
