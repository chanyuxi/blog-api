import type { AuthConfig } from './interface'
import type { Database } from '@/db'
import type { RedisClientType } from 'redis'

import { Logger } from '@nestjs/common'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { emailOTP } from 'better-auth/plugins/email-otp'

import { authSchema } from '@/db/schema/auth'

import { createEmailSender } from './adapters/email'
import { createRedisSecondaryStorage } from './adapters/secondary-storage'
import { toPasswordResetEmail, toVerificationEmail, VERIFICATION_MINUTES } from './mapper'

export type Auth = ReturnType<typeof createAuth>

export function createAuth(
  db: Database,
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
    // Only registration uses codes. Resends go through /send-verification-email.
    disabledPaths: [
      '/sign-in/email-otp',
      '/email-otp/send-verification-otp',
      '/email-otp/request-password-reset',
      '/email-otp/reset-password',
      '/forget-password/email-otp',
    ],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ url, user }) => send(user.email, toPasswordResetEmail(url)),
    },
    emailVerification: {
      autoSignInAfterVerification: true,
      sendOnSignUp: true,
    },

    logger: { level: 'warn', log: logAuth },

    plugins: [
      emailOTP({
        disableSignUp: true,
        expiresIn: VERIFICATION_MINUTES * 60,
        otpLength: 6,
        overrideDefaultEmailVerification: true,
        sendVerificationOTP: ({ email, otp }) => send(email, toVerificationEmail(otp)),
        storeOTP: 'hashed',
      }),
    ],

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
