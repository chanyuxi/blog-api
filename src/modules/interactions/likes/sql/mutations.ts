import type { Database } from '@/db'

import { and, eq } from 'drizzle-orm'

import { entryLikes } from '@/db/schema/app'

export async function deleteLike(db: Database, entryId: string, userId: string) {
  await db
    .delete(entryLikes)
    .where(and(eq(entryLikes.entryId, entryId), eq(entryLikes.userId, userId)))
}

export async function insertLike(db: Database, entryId: string, userId: string) {
  await db
    .insert(entryLikes)
    .values({ entryId, userId })
    .onConflictDoNothing({ target: [entryLikes.userId, entryLikes.entryId] })
}
