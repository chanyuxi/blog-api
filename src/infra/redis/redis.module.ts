import type { OnApplicationShutdown } from '@nestjs/common'
import type { RedisClientType } from 'redis'

import { Global, Inject, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { connectRedis } from './client'

export const REDIS = Symbol('REDIS')

@Global()
@Module({
  exports: [REDIS],
  providers: [
    { inject: [ConfigService], provide: REDIS, useFactory: connectRedis },
  ],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly client: null | RedisClientType) {}

  onApplicationShutdown() {
    if (this.client?.isOpen) {
      this.client.destroy()
    }
  }
}
