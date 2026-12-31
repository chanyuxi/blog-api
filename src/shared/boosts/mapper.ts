import type { BoostRecord, BoostTarget } from './interface'
import type { Boost, BoostPreview } from '@chanyuxi/blog-contracts/interactions'

import { boostCursor } from './pagination'

export function toBoost(record: BoostRecord): Boost {
  return {
    author: record.author,
    body: record.body,
    createdAt: record.createdAt.toISOString(),
    id: record.id,
    updatedAt: record.updatedAt.toISOString(),
  }
}

export function toBoostPreview(
  target: BoostTarget,
  boostCount: number,
  rows: BoostRecord[],
  limit: number,
): BoostPreview {
  const items = rows.slice(0, limit)
  const last = items.at(-1)

  return {
    boostCount,
    boostPreview: items.map(toBoost),
    boostsNextCursor: last && rows.length > limit ? boostCursor(target).encode(last) : null,
  }
}
