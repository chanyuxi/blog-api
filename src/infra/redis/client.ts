import type { AppConfig } from '@/core/config/env'
import type { ConfigService } from '@nestjs/config'
import type { RedisClientType } from 'redis'

import { Logger } from '@nestjs/common'
import { createClient } from 'redis'

export function connectRedis(
  config: ConfigService<AppConfig, true>,
): null | RedisClientType {
  const url = config.get('REDIS_URL', { infer: true })

  if (url === undefined) {
    return null
  }

  const client = createClient({
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 3000,
      reconnectStrategy: retries => Math.min(100 * (retries + 1), 5000),
    },
    url,
  })

  client.on('error', () =>
    Logger.warn('Redis connection unavailable', 'Redis'),
  )

  client
    .connect()
    .catch(() => Logger.error('Redis connection failed', 'Redis'))

  return client
}
