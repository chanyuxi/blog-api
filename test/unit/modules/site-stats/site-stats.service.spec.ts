import type { SiteStatsRepositoryPort } from '@/modules/site-stats/site-stats.repository'

import { describe, expect, it, vi } from 'vitest'

import { SiteStatsService } from '@/modules/site-stats/site-stats.service'

function createMetrics() {
  return {
    getTotal: vi
      .fn()
      .mockImplementation(async (metric: 'likes' | 'views') =>
        metric === 'views' ? 10 : 6,
      ),
    increment: vi.fn().mockResolvedValue(11),
  }
}

function createRepository(
  overrides: Partial<SiteStatsRepositoryPort> = {},
): SiteStatsRepositoryPort {
  return {
    getCounters: vi.fn().mockResolvedValue({ posts: 4, users: 2 }),
    ...overrides,
  }
}

describe('site stats service', () => {
  it('returns content counters with views and likes', async () => {
    const service = new SiteStatsService(createRepository(), createMetrics())

    await expect(service.getStats()).resolves.toEqual({
      likes: 6,
      posts: 4,
      users: 2,
      views: 10,
    })
  })

  it('records a view and returns the updated view total', async () => {
    const metrics = createMetrics()
    const service = new SiteStatsService(createRepository(), metrics)

    await expect(service.recordView()).resolves.toBe(11)
    expect(metrics.increment).toHaveBeenCalledWith('views', 1)
  })

  it('reads and increments the site-wide likes counter', async () => {
    const metrics = createMetrics()

    metrics.getTotal.mockResolvedValueOnce(15)
    metrics.increment.mockResolvedValueOnce(18)

    const service = new SiteStatsService(createRepository(), metrics)

    await expect(service.getSiteLikes()).resolves.toBe(15)
    await expect(service.incrementSiteLikes(3)).resolves.toBe(18)
    expect(metrics.increment).toHaveBeenCalledWith('likes', 3)
  })
})
