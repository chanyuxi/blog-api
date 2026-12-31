import type { BoostSelector } from '../../../boosts/interface'
import type { Transaction } from '@/db'
import type { BoostTarget } from '@/shared/boosts/interface'

import { and, eq, sql } from 'drizzle-orm'

import { commentBoosts, entryBoosts } from '@/db/schema/app'

import { boostTable } from './queries'

export function deleteBoost(tx: Transaction, target: BoostTarget, selector: BoostSelector) {
  const { condition, table } = boostTable(target)
  const match = 'authorId' in selector
    ? eq(table.authorId, selector.authorId)
    : eq(table.id, selector.boostId)

  return tx.delete(table).where(and(condition, match)).returning({ id: table.id })
}

export function insertBoost(tx: Transaction, target: BoostTarget, authorId: string, body: string) {
  return target.commentId
    ? tx.insert(commentBoosts).values({ authorId, body, commentId: target.commentId })
    : tx.insert(entryBoosts).values({ authorId, body, entryId: target.id })
}

export function updateBoost(tx: Transaction, target: BoostTarget, id: string, body: string) {
  const { condition, table } = boostTable(target)

  return tx.update(table).set({ body, updatedAt: sql`clock_timestamp()` })
    .where(and(condition, eq(table.id, id)))
    .returning({ updatedAt: table.updatedAt })
}
