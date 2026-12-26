import type {
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler'
import type { RedisClientType } from 'redis'

import { ServiceUnavailableException } from '@nestjs/common'

import { REDIS_KEY_PREFIX, redisCommand } from './redis'

// An increment and its expiry must succeed together, even across API replicas.
const incrementWindow = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('PTTL', KEYS[1])}
`

export class RedisWindow implements ThrottlerStorage {
  constructor(private readonly client: RedisClientType) {}

  async increment(key: string, ttl: number, limit: number) {
    try {
      const [totalHits, remaining] = (await redisCommand(this.client).eval(
        incrementWindow,
        {
          arguments: [String(ttl)],
          keys: [`${REDIS_KEY_PREFIX}limit:${key}`],
        },
      )) as [number, number]

      const timeToExpire = Math.max(1, Math.ceil(remaining / 1000))
      const isBlocked = totalHits > limit

      return {
        isBlocked,
        timeToBlockExpire: isBlocked ? timeToExpire : 0,
        timeToExpire,
        totalHits,
      }
    }
    catch {
      throw new ServiceUnavailableException()
    }
  }
}

export function rateLimits(
  redis: null | RedisClientType,
): ThrottlerModuleOptions {
  return {
    storage: redis ? new RedisWindow(redis) : undefined,
    throttlers: [{ limit: 120, ttl: 60000 }],
  }
}
