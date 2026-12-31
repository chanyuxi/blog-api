import type { CommentCreateInput } from '../../../comments/interface'
import type { Transaction } from '@/db'

import { and, eq, isNull, sql } from 'drizzle-orm'

import { commentLikes, entryComments } from '@/db/schema/app'

export function deleteCommentLike(tx: Transaction, commentId: string, userId: string) {
  return tx.delete(commentLikes).where(and(
    eq(commentLikes.commentId, commentId),
    eq(commentLikes.userId, userId),
  ))
}

export function insertComment(tx: Transaction, input: CommentCreateInput, rootId: null | string) {
  return tx
    .insert(entryComments)
    .values({ ...input, rootId })
    .returning({ id: entryComments.id })
}

export function insertCommentLike(tx: Transaction, commentId: string, userId: string) {
  return tx.insert(commentLikes).values({ commentId, userId }).onConflictDoNothing()
}

export async function softDeleteComment(
  tx: Transaction,
  entryId: string,
  commentId: string,
) {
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
}

export async function softDeleteReplies(
  tx: Transaction,
  entryId: string,
  commentId: string,
) {
  await tx
    .update(entryComments)
    .set({ deletedAt: sql`now()` })
    .where(
      and(
        eq(entryComments.entryId, entryId),
        eq(entryComments.rootId, commentId),
        isNull(entryComments.deletedAt),
      ),
    )
}
