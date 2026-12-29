import type { AppConfig } from '@/core/config/env'
import type { BlogDatabase } from '@/db/database.module'
import type { RedisClientType } from 'redis'

import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { DATABASE } from '@/db/database.module'
import { REDIS } from '@/infra/redis/redis.module'

import { createAuth } from './auth.factory'
import { SessionGuard } from './session/session.guard'
import { BETTER_AUTH } from './tokens'

type AuthConfig = ConfigService<AppConfig, true>

@Module({
  exports: [BETTER_AUTH, SessionGuard],
  providers: [
    {
      inject: [DATABASE, ConfigService, REDIS],
      provide: BETTER_AUTH,
      useFactory: (
        db: BlogDatabase,
        config: AuthConfig,
        redis: null | RedisClientType,
      ) => createAuth(db, config, redis),
    },
    SessionGuard,
  ],
})
export class AuthModule {}
