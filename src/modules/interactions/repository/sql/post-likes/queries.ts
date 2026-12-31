import type { Database } from '@/db'

import { and, eq, sql } from 'drizzle-orm'

import { entryLikes } from '@/db/schema/app'

export function selectPostLike(db: Database, entryId: string, userId: string) {
  return db
    .select({ userId: entryLikes.userId })
    .from(entryLikes)
    .where(and(eq(entryLikes.entryId, entryId), eq(entryLikes.userId, userId)))
    .limit(1)
}

export function selectPostLikeCount(db: Database, entryId: string) {
  return db
    .select({ value: sql<number>`count(*)::int` })
    .from(entryLikes)
    .where(eq(entryLikes.entryId, entryId))
}
