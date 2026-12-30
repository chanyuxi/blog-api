import type { Database, Transaction } from '@/db'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SiteStatsRepository } from '@/modules/site-stats/repository/repository'
import { upsertDaily } from '@/modules/site-stats/repository/sql/mutations'

vi.mock('@/modules/site-stats/repository/sql/mutations', () => ({
  upsertDaily: vi.fn(),
}))

function createRepository() {
  const tx = {} as Transaction
  const transaction = vi.fn((work: (tx: Transaction) => Promise<void>) => work(tx))
  const database = { transaction } as unknown as Database

  return { database, repository: new SiteStatsRepository(database), transaction, tx }
}

beforeEach(() => {
  vi.mocked(upsertDaily).mockReset()
})

describe('SiteStatsRepository', () => {
  it('writes a direct increment without opening a batch transaction', async () => {
    const { database, repository, transaction } = createRepository()

    await repository.addDaily('views', '2026-12-28', 1)

    expect(transaction).not.toHaveBeenCalled()
    expect(upsertDaily).toHaveBeenCalledWith(database, 'views', '2026-12-28', 1)
  })

  it('commits positive daily increments in one transaction', async () => {
    const { repository, transaction, tx } = createRepository()

    await repository.applyPending('likes', [
      { amount: 3, day: '2026-12-27' },
      { amount: 0, day: '2026-12-28' },
      { amount: 5, day: '2026-12-29' },
    ])

    expect(transaction).toHaveBeenCalledTimes(1)
    expect(vi.mocked(upsertDaily).mock.calls).toEqual([
      [tx, 'likes', '2026-12-27', 3],
      [tx, 'likes', '2026-12-29', 5],
    ])
  })

  it('skips the transaction when no positive increments remain', async () => {
    const { repository, transaction } = createRepository()

    await repository.applyPending('views', [{ amount: -1, day: '2026-12-28' }])

    expect(transaction).not.toHaveBeenCalled()
    expect(upsertDaily).not.toHaveBeenCalled()
  })

  it('propagates a failed write so the store can restore the snapshot', async () => {
    const { repository } = createRepository()
    const error = new Error('write failed')

    vi.mocked(upsertDaily).mockRejectedValueOnce(error)

    await expect(repository.applyPending('views', [
      { amount: 1, day: '2026-12-28' },
    ])).rejects.toBe(error)
  })
})
