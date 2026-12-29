import type { RedisClientType } from 'redis'

import { describe, expect, it, vi } from 'vitest'

import { SITE_METRICS_FLUSH_INTERVAL_MS } from '@/modules/site-stats/metrics/config'
import { SiteMetricsStore } from '@/modules/site-stats/metrics/metrics.store'

function createRedis(overrides: Record<string, unknown> = {}) {
  const client = {
    del: vi.fn().mockResolvedValue(1),
    eval: vi.fn(),
    exists: vi.fn(),
    get: vi.fn(),
    set: vi.fn(),
    withCommandOptions: vi.fn(),
    ...overrides,
  }

  client.withCommandOptions.mockReturnValue(client)

  return client as unknown as RedisClientType & typeof client
}

function createRepository() {
  return {
    addDaily: vi.fn().mockResolvedValue(undefined),
    applyPending: vi.fn().mockResolvedValue(undefined),
    getTotal: vi.fn().mockResolvedValue(0),
  }
}

describe('site metrics store', () => {
  it('uses PostgreSQL directly when Redis is disabled', async () => {
    const repository = createRepository()

    repository.getTotal.mockResolvedValue(7)

    const service = new SiteMetricsStore(repository, null)

    expect(await service.getTotal('views')).toBe(7)
    expect(await service.increment('views', 2)).toBe(7)
    expect(repository.addDaily).toHaveBeenCalledWith(
      'views',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      2,
    )
  })

  it('returns the cached Redis total without reading PostgreSQL', async () => {
    const repository = createRepository()
    const redis = createRedis()

    redis.get.mockResolvedValue('12')

    const service = new SiteMetricsStore(repository, redis)

    expect(await service.getTotal('likes')).toBe(12)
    expect(repository.getTotal).not.toHaveBeenCalled()
  })

  it('seeds the Redis total before the first increment', async () => {
    const repository = createRepository()

    repository.getTotal.mockResolvedValue(40)

    const redis = createRedis()

    redis.exists.mockResolvedValue(0)
    redis.eval.mockResolvedValue(45)

    const service = new SiteMetricsStore(repository, redis)

    expect(await service.increment('likes', 5)).toBe(45)
    expect(repository.getTotal).toHaveBeenCalledWith('likes')
    expect(redis.eval).toHaveBeenCalledWith(
      expect.stringContaining('HINCRBY'),
      expect.objectContaining({
        arguments: ['40', '5', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)],
        keys: ['blog:metrics:total:likes', 'blog:metrics:pending:likes'],
      }),
    )
  })

  it('does not re-read PostgreSQL when the Redis total already exists', async () => {
    const repository = createRepository()
    const redis = createRedis()

    redis.exists.mockResolvedValue(1)
    redis.eval.mockResolvedValue(8)

    const service = new SiteMetricsStore(repository, redis)

    expect(await service.increment('views', 1)).toBe(8)
    expect(repository.getTotal).not.toHaveBeenCalled()
    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ arguments: ['0', '1', expect.any(String)] }),
    )
  })

  it('falls back to PostgreSQL when a Redis command fails', async () => {
    const repository = createRepository()

    repository.getTotal.mockResolvedValue(9)

    const redis = createRedis()

    redis.get.mockRejectedValue(new Error('redis down'))

    const service = new SiteMetricsStore(repository, redis)

    expect(await service.getTotal('views')).toBe(9)
    expect(repository.getTotal).toHaveBeenCalledWith('views')
  })

  it('invalidates the Redis total after a PostgreSQL fallback write', async () => {
    const repository = createRepository()

    repository.getTotal.mockResolvedValue(12)

    const redis = createRedis()

    redis.exists.mockRejectedValue(new Error('redis down'))

    const service = new SiteMetricsStore(repository, redis)

    expect(await service.increment('views', 1)).toBe(12)
    expect(repository.addDaily).toHaveBeenCalled()
    expect(redis.del).toHaveBeenCalledWith('blog:metrics:total:views')
  })

  it('drains pending counters into daily rollups', async () => {
    const repository = createRepository()
    const redis = createRedis()

    redis.eval.mockImplementation(
      async (_script: string, options: { keys: string[] }) =>
        options.keys[0]?.endsWith(':likes') ? ['2026-12-26', '3'] : [],
    )

    const service = new SiteMetricsStore(repository, redis)

    await service.flush()

    expect(repository.applyPending).toHaveBeenCalledWith('likes', [
      { amount: 3, day: '2026-12-26' },
    ])
    expect(repository.applyPending).toHaveBeenCalledTimes(1)
  })

  it('restores drained counters atomically when a flush fails', async () => {
    const repository = createRepository()

    repository.applyPending.mockRejectedValue(new Error('postgres down'))

    const redis = createRedis()

    redis.eval.mockImplementation(
      async (script: string, options: { keys: string[] }) => {
        if (script.includes('HGETALL')) {
          return options.keys[0]?.endsWith(':likes')
            ? ['2026-12-26', '3']
            : []
        }

        return 1
      },
    )

    const service = new SiteMetricsStore(repository, redis)

    await service.flush()

    expect(redis.eval).toHaveBeenCalledWith(
      expect.stringContaining('HINCRBY'),
      expect.objectContaining({
        arguments: ['2026-12-26', '3'],
        keys: ['blog:metrics:pending:likes'],
      }),
    )
  })

  it('reuses an in-flight flush instead of overlapping', async () => {
    const repository = createRepository()
    const redis = createRedis()

    redis.eval.mockResolvedValue([])

    const service = new SiteMetricsStore(repository, redis)

    await Promise.all([service.flush(), service.flush()])

    expect(redis.eval).toHaveBeenCalledTimes(2)
  })

  it('flushes more often than every five minutes', () => {
    expect(SITE_METRICS_FLUSH_INTERVAL_MS).toBeLessThanOrEqual(5 * 60_000)
  })
})
