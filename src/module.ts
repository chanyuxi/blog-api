import process from 'node:process'

import { Module, StandardSchemaSerializerInterceptor } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'

import { envSchema } from '@/core/config/env'
import { loggerOptions } from '@/core/config/logger'
import { ApiExceptionFilter } from '@/core/http/filter'
import { ApiEnvelopeInterceptor } from '@/core/http/interceptor'
import { DatabaseModule } from '@/db/module'
import { rateLimitOptions } from '@/infra/rate-limit/options'
import { REDIS_CLIENT_TOKEN, RedisModule } from '@/infra/redis/module'
import { AuthModule } from '@/modules/auth/module'
import { SessionGuard } from '@/modules/auth/session/guard'
import { ChatModule } from '@/modules/chat/module'
import { HealthModule } from '@/modules/health/module'
import { InteractionsModule } from '@/modules/interactions/module'
import { PostsModule } from '@/modules/posts/module'
import { SiteStatsModule } from '@/modules/site-stats/module'
import { UserProfilesModule } from '@/modules/user-profiles/module'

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
      inject: [REDIS_CLIENT_TOKEN],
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

    // Responses unwind in reverse order. Validate the payload before wrapping it.
    { provide: APP_INTERCEPTOR, useClass: ApiEnvelopeInterceptor },
    { provide: APP_INTERCEPTOR, useClass: StandardSchemaSerializerInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
