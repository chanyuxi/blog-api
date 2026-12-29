import type { ThrottlerModuleOptions } from '@nestjs/throttler'
import type { RedisClientType } from 'redis'

import { RedisWindow } from './redis-window'

export function rateLimitOptions(
  redis: null | RedisClientType,
): ThrottlerModuleOptions {
  return {
    storage: redis ? new RedisWindow(redis) : undefined,
    throttlers: [{ limit: 120, ttl: 60000 }],
  }
}
