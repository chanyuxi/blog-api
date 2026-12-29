import type { OnApplicationShutdown } from '@nestjs/common'
import type { RedisClientType } from 'redis'

import { Global, Inject, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { connectRedis } from './client'

export const REDIS_CLIENT_TOKEN = Symbol('REDIS')

@Global()
@Module({
  exports: [REDIS_CLIENT_TOKEN],
  providers: [
    {
      inject: [ConfigService],
      provide: REDIS_CLIENT_TOKEN,
      useFactory: connectRedis,
    },
  ],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: null | RedisClientType,
  ) {}

  onApplicationShutdown() {
    if (this.redisClient?.isOpen) {
      this.redisClient.destroy()
    }
  }
}
