import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { DATABASE_TOKEN } from '@/db/module'
import { REDIS_CLIENT_TOKEN } from '@/infra/redis/module'

import { createAuth } from './factory'
import { SessionGuard } from './session/guard'
import { BETTER_AUTH_TOKEN } from './tokens'

@Module({
  exports: [BETTER_AUTH_TOKEN, SessionGuard],
  providers: [
    {
      inject: [DATABASE_TOKEN, ConfigService, REDIS_CLIENT_TOKEN],
      provide: BETTER_AUTH_TOKEN,
      useFactory: createAuth,
    },
    SessionGuard,
  ],
})
export class AuthModule {}
