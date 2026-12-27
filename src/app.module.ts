import type { AppConfig } from '@/core/config'

import process from 'node:process'

import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'

import { ApiEnvelopeInterceptor } from '@/core/api-envelope.interceptor'
import { ApiExceptionFilter } from '@/core/api-exception.filter'
import { envSchema } from '@/core/config'
import { DatabaseModule } from '@/db/database.module'
import { rateLimits } from '@/infra/rate-limit'
import { REDIS, RedisModule } from '@/infra/redis.module'
import { AuthModule } from '@/modules/auth/auth.module'
import { SessionGuard } from '@/modules/auth/auth.session.guard'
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
    ThrottlerModule.forRootAsync({ inject: [REDIS], useFactory: rateLimits }),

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

function loggerOptions(config: ConfigService<AppConfig, true>) {
  return {
    pinoHttp: {
      level: config.get('LOG_LEVEL', { infer: true }),

      redact: ['password', 'token', 'authorization', 'cookie'],

      serializers: {
        err: (error: unknown) => {
          if (!(error instanceof Error)) {
            return { type: 'UnknownError' }
          }

          return {
            message: error.message,
            stack: error.stack,
            type: error.name,
          }
        },
        req: (req: { id: string, method: string, url?: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url?.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({
          statusCode: res.statusCode,
        }),
      },
    },
  }
}
