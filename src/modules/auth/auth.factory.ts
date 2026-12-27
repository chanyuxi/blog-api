import type { AppConfig } from '@/core/config'
import type { BlogDatabase } from '@/db/database.module'
import type { ConfigService } from '@nestjs/config'
import type { RedisClientType } from 'redis'

import { Logger } from '@nestjs/common'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'

import { authSchema } from '@/db/schema/auth'

import { createEmailSender } from './auth.email'
import { createRedisSecondaryStorage } from './auth.secondary-storage'

export type BlogAuth = ReturnType<typeof createAuth>

type AuthConfig = ConfigService<AppConfig, true>

export function createAuth(
  db: BlogDatabase,
  config: AuthConfig,
  redis: null | RedisClientType,
) {
  const send = createEmailSender(config)
  const secondaryStorage
    = redis === null ? undefined : createRedisSecondaryStorage(redis)
  const baseUrl = config.getOrThrow<string>('BETTER_AUTH_URL')
  const secondaryUrl = config.get('BETTER_AUTH_SECONDARY_URL', { infer: true })
  const trustedOrigins = [
    ...new Set([
      ...config.getOrThrow<string[]>('CORS_ORIGINS'),
      baseUrl,
    ]),
  ]

  return betterAuth({
    advanced: {
      cookiePrefix: 'chanyuxi',
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: ['x-client-ip'] },
      useSecureCookies: config.get('NODE_ENV', { infer: true }) === 'production',
    },

    appName: 'Chanyuxi Blog',
    basePath: '/api/auth',
    baseURL: secondaryUrl
      ? {
          allowedHosts: [new URL(baseUrl).host, new URL(secondaryUrl).host],
          protocol: 'https',
        }
      : baseUrl,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: authSchema,
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      requireEmailVerification: Boolean(send),
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: send?.('Reset your password'),
    },
    emailVerification: send
      ? {
          sendOnSignUp: true,
          sendVerificationEmail: send('Verify your email address'),
        }
      : undefined,

    logger: {
      level: 'warn',
      log(level, message, ...args) {
        const error = args.find((arg): arg is Error => arg instanceof Error)
        const suffix = error ? `: ${error.message}` : ''

        if (level === 'error') {
          Logger.error(`${message}${suffix}`, error?.stack, 'BetterAuth')
        }
        else {
          Logger.warn(`${message}${suffix}`, 'BetterAuth')
        }
      },
    },

    rateLimit: {
      enabled: true,
      max: 60,
      ...(secondaryStorage ? { storage: 'secondary-storage' as const } : {}),
      window: 60,
    },

    secondaryStorage,

    secret: config.getOrThrow<string>('AUTH_SECRET'),

    trustedOrigins,
  })
}
