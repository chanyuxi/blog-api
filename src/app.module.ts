import process from 'node:process'

import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'

import { envSchema } from '@/core/config/env'
import { loggerOptions } from '@/core/config/logger'
import { ApiEnvelopeInterceptor } from '@/core/http/api-envelope.interceptor'
import { ApiExceptionFilter } from '@/core/http/api-exception.filter'
import { DatabaseModule } from '@/db/database.module'
import { rateLimitOptions } from '@/infra/rate-limit/options'
import { REDIS, RedisModule } from '@/infra/redis/redis.module'
import { AuthModule } from '@/modules/auth/auth.module'
import { SessionGuard } from '@/modules/auth/session/session.guard'
import { ChatModule } from '@/modules/chat/chat.module'
import { HealthModule } from '@/modules/health/health.module'
import { InteractionsModule } from '@/modules/interactions/interactions.module'
import { PostsModule } from '@/modules/posts/posts.module'
import { SiteStatsModule } from '@/modules/site-stats/site-stats.module'
import { UserProfilesModule } from '@/modules/user-profiles/user-profiles.module'

@Module({
  imports: [
    ConfigModule.forRoot({
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      isGlobal: true,
      validate: env => envSchema.parse(env),
    }),

    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: loggerOptions,
    }),

    DatabaseModule,
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [REDIS],
      useFactory: rateLimitOptions,
    }),

    AuthModule,
    HealthModule,
    InteractionsModule,
    PostsModule,
    UserProfilesModule,
    SiteStatsModule,
    ChatModule,
  ],

  providers: [
    ThrottlerGuard,

    { provide: APP_GUARD, useExisting: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: SessionGuard },

    { provide: APP_INTERCEPTOR, useClass: ApiEnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
