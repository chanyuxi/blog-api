import type { DatabaseExecutor, Transaction } from '@/db'

import { and, eq, isNull } from 'drizzle-orm'

import { entries } from '@/db/schema/app'

export async function isPublishedPost(db: DatabaseExecutor, entryId: string) {
  const [entry] = await selectPublishedPost(db, entryId)

  return entry !== undefined
}

export async function lockPublishedPost(tx: Transaction, entryId: string, mode: 'no key update' | 'share' = 'share') {
  const [entry] = await selectPublishedPost(tx, entryId).for(mode)

  return entry !== undefined
}

export function publishedPostCondition(entryId: string) {
  return and(
    eq(entries.id, entryId),
    eq(entries.kind, 'post'),
    eq(entries.status, 'published'),
    isNull(entries.deletedAt),
  )
}

function selectPublishedPost(db: DatabaseExecutor, entryId: string) {
  return db
    .select({ id: entries.id })
    .from(entries)
    .where(publishedPostCondition(entryId))
    .limit(1)
}
