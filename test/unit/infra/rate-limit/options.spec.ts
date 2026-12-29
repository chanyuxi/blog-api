import type { RedisClientType } from 'redis'

import { describe, expect, it } from 'vitest'

import { rateLimitOptions } from '@/infra/rate-limit/options'
import { RedisWindow } from '@/infra/rate-limit/redis-window'

describe('rate limit options', () => {
  it('uses a shared window when Redis is configured', () => {
    expect(rateLimitOptions({} as RedisClientType)).toMatchObject({
      storage: expect.any(RedisWindow),
      throttlers: [{ limit: 120, ttl: 60000 }],
    })
  })

  it('falls back to in-memory throttling when Redis is not configured', () => {
    expect(rateLimitOptions(null)).toMatchObject({
      storage: undefined,
      throttlers: [{ limit: 120, ttl: 60000 }],
    })
  })
})
