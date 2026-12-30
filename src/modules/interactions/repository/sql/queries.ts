import type { Database, DatabaseExecutor, Transaction } from '@/db'

import { and, eq, isNull } from 'drizzle-orm'

import { entries } from '@/db/schema/app'

export async function isPublishedPost(db: Database, entryId: string) {
  const [entry] = await selectPublishedPost(db, entryId)

  return entry !== undefined
}

export async function lockPublishedPost(tx: Transaction, entryId: string) {
  const [entry] = await selectPublishedPost(tx, entryId).for('share')

  return entry !== undefined
}

function selectPublishedPost(db: DatabaseExecutor, entryId: string) {
  return db
    .select({ id: entries.id })
    .from(entries)
    .where(
      and(
        eq(entries.id, entryId),
        eq(entries.kind, 'post'),
        eq(entries.status, 'published'),
        isNull(entries.deletedAt),
      ),
    )
    .limit(1)
}
