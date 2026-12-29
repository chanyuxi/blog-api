import type { CommentCreateInput } from '../interface'
import type { Database, Transaction } from '@/db'

import { and, eq, isNull, sql } from 'drizzle-orm'

import { entryComments } from '@/db/schema/app'

export function insertComment(db: Database, input: CommentCreateInput) {
  return db
    .insert(entryComments)
    .values(input)
    .returning({ id: entryComments.id })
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
        eq(entryComments.parentId, commentId),
        isNull(entryComments.deletedAt),
      ),
    )
}
