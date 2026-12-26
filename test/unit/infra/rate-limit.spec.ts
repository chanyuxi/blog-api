import type { RedisClientType } from 'redis'

import { describe, expect, it, vi } from 'vitest'

import { rateLimits, RedisWindow } from '@/infra/rate-limit'

function createClient(evalMock = vi.fn()) {
  const client = {
    eval: evalMock,
    withCommandOptions: vi.fn(() => client),
  }

  return client as unknown as { eval: typeof evalMock } & RedisClientType
}

describe('redisWindow', () => {
  it('increments the shared key and reports blocking past the limit', async () => {
    const evalMock = vi
      .fn()
      .mockResolvedValueOnce([3, 59_000])
      .mockResolvedValueOnce([6, 10_001])
    const window = new RedisWindow(createClient(evalMock))

    const allowed = await window.increment('abc', 60_000, 5)
    const blocked = await window.increment('abc', 60_000, 5)

    expect(evalMock).toHaveBeenCalledWith(
      expect.stringContaining('redis.call(\'INCR\''),
      expect.objectContaining({
        arguments: ['60000'],
        keys: ['blog:limit:abc'],
      }),
    )
    expect(allowed).toEqual({
      isBlocked: false,
      timeToBlockExpire: 0,
      timeToExpire: 59,
      totalHits: 3,
    })
    expect(blocked).toMatchObject({
      isBlocked: true,
      timeToExpire: 11,
      totalHits: 6,
    })
  })

  it('fails closed when Redis cannot be reached', async () => {
    const evalMock = vi.fn().mockRejectedValue(new Error('down'))
    const window = new RedisWindow(createClient(evalMock))

    await expect(window.increment('abc', 60_000, 5)).rejects.toMatchObject({
      status: 503,
    })
  })

  it('falls back to in-memory throttling when Redis is not configured', () => {
    expect(rateLimits(null)).toMatchObject({
      storage: undefined,
      throttlers: [{ limit: 120, ttl: 60000 }],
    })
  })
})
