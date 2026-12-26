import type { AppConfig } from '@/core/config'
import type { OnApplicationShutdown } from '@nestjs/common'
import type { RedisClientType } from 'redis'

import { Global, Inject, Logger, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createClient } from 'redis'

export const REDIS = Symbol('REDIS')

@Global()
@Module({
  exports: [REDIS],
  providers: [{ inject: [ConfigService], provide: REDIS, useFactory: connect }],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly client: null | RedisClientType) {}

  onApplicationShutdown() {
    if (this.client?.isOpen) {
      this.client.destroy()
    }
  }
}

function connect(config: ConfigService<AppConfig, true>): null | RedisClientType {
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
