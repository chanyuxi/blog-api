import type { BoostSelector, BoostsRepositoryPort } from '../boosts/interface'
import type { Database, Transaction } from '@/db'
import type { BoostCursor, BoostTarget } from '@/shared/boosts/interface'

import { MAX_BOOSTS_PER_TARGET } from '@chanyuxi/blog-contracts/interactions'
import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'

import { deleteBoost, insertBoost, updateBoost } from './sql/boosts/mutations'
import { isVisibleTarget, lockBoostTarget, selectBoostCount, selectBoosts, selectViewerBoost } from './sql/boosts/queries'

@Injectable()
export class BoostsRepository implements BoostsRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  get(target: BoostTarget, userId: string) {
    return this.read(target, tx => selectViewerBoost(tx, target, userId))
  }

  list(target: BoostTarget, take: number, after?: BoostCursor) {
    return this.read(target, tx => selectBoosts(tx, target, take, after))
  }

  put(target: BoostTarget, authorId: string, body: string) {
    return this.write(target, async (tx) => {
      const existing = await selectViewerBoost(tx, target, authorId)

      if (existing) {
        if (body === existing.body) {
          return existing
        }

        const [saved] = await updateBoost(tx, target, existing.id, body)

        return { ...existing, body, updatedAt: saved!.updatedAt }
      }

      if (await selectBoostCount(tx, target) >= MAX_BOOSTS_PER_TARGET) {
        return 'full' as const
      }

      await insertBoost(tx, target, authorId, body)
      const created = await selectViewerBoost(tx, target, authorId)

      if (!created) {
        throw new Error('Created Boost was not found')
      }

      return created
    })
  }

  remove(target: BoostTarget, selector: BoostSelector) {
    return this.write(target, async (tx) => {
      const [removed] = await deleteBoost(tx, target, selector)

      return removed?.id ?? null
    })
  }

  private read<T>(target: BoostTarget, query: (tx: Transaction) => Promise<T>) {
    return this.database.transaction(async tx => await isVisibleTarget(tx, target) ? query(tx) : undefined,
      { accessMode: 'read only', isolationLevel: 'repeatable read' })
  }

  private write<T>(target: BoostTarget, mutate: (tx: Transaction) => Promise<T>) {
    // Separate statements after the parent lock see commits made while we waited.
    return this.database.transaction(async tx => await lockBoostTarget(tx, target) ? mutate(tx) : undefined,
      { isolationLevel: 'read committed' })
  }
}
