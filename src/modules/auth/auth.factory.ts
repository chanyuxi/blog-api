import type { AppConfig } from '@/core/config/env'
import type { BlogDatabase } from '@/db/database.module'
import type { ConfigService } from '@nestjs/config'
import type { RedisClientType } from 'redis'

import { Logger } from '@nestjs/common'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'

import { authSchema } from '@/db/schema/auth'

import { createEmailSender } from './adapters/email'
import { createRedisSecondaryStorage } from './adapters/secondary-storage'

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
  const { baseURL, trustedOrigins } = authUrls(config)

  return betterAuth({
    advanced: {
      cookiePrefix: 'chanyuxi',
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: ['x-client-ip'] },
      useSecureCookies: config.get('NODE_ENV', { infer: true }) === 'production',
    },

    appName: 'Chanyuxi Blog',
    basePath: '/api/auth',
    baseURL,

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

    logger: { level: 'warn', log: logAuth },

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

function authUrls(config: AuthConfig) {
  const primary = config.getOrThrow<string>('BETTER_AUTH_URL')
  const secondary = config.get('BETTER_AUTH_SECONDARY_URL', { infer: true })
  const origins = config.getOrThrow<string[]>('CORS_ORIGINS')

  return {
    baseURL: secondary
      ? {
          allowedHosts: [new URL(primary).host, new URL(secondary).host],
          protocol: 'https' as const,
        }
      : primary,
    trustedOrigins: [...new Set([...origins, primary])],
  }
}

function logAuth(level: string, message: string, ...args: unknown[]) {
  const error = args.find(arg => arg instanceof Error)
  const suffix = error ? `: ${error.message}` : ''

  if (level === 'error') {
    Logger.error(`${message}${suffix}`, error?.stack, 'BetterAuth')
  }
  else {
    Logger.warn(`${message}${suffix}`, 'BetterAuth')
  }
}
