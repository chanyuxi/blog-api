import { z } from 'zod'

import { trustProxySchema } from './trust-proxy'

const booleanString = z
  .enum(['true', 'false'])
  .transform(value => value === 'true')

const origin = z
  .url({ protocol: /^https?$/ })
  .refine(
    s => URL.parse(s)?.origin === s && !s.includes('*'),
    'Use an exact HTTP origin without a trailing slash',
  )

function isPartiallyConfigured(values: unknown[]) {
  const count = values.filter(value => value !== undefined).length

  return count > 0 && count < values.length
}

export const envSchema = z
  .object({
    AI_API_KEY: z.string().optional(),
    AI_BASE_URL: z.url().optional(),
    AI_MODEL: z.string().default('gpt-4o-mini'),

    AUTH_SECRET: z
      .string()
      .min(32)
      .refine(
        s => !s.startsWith('replace-') && new Set(s).size >= 8,
        'Supply a randomly generated secret',
      ),
    BETTER_AUTH_SECONDARY_URL: origin
      .refine(
        url => url.startsWith('https://'),
        'The second API origin requires HTTPS',
      )
      .optional(),
    BETTER_AUTH_URL: origin.default('http://localhost:3000'),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform(s => s.split(',').map(v => v.trim()))
      .pipe(z.array(origin)),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(8),

    HOST: z.string().min(1).default('127.0.0.1'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
      .default('info'),
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),

    REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),

    SMTP_FROM: z.email().optional(),
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65_535).optional(),
    SMTP_SECURE: booleanString.default(false),
    SMTP_USER: z.string().min(1).optional(),

    STORAGE_ACCESS_KEY_ID: z.string().min(1).optional(),
    STORAGE_ENDPOINT: z.url().optional(),
    STORAGE_REGION: z.string().min(1).optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().min(1).optional(),

    TRUST_PROXY: trustProxySchema,
  })
  .superRefine((env, context) => {
    if (isPartiallyConfigured([env.AI_API_KEY, env.AI_BASE_URL])) {
      context.addIssue({
        code: 'custom',
        message: 'Configure AI_API_KEY and AI_BASE_URL together',
        path: ['AI_API_KEY'],
      })
    }

    if (
      (env.NODE_ENV === 'production' || env.BETTER_AUTH_SECONDARY_URL !== undefined)
      && !env.BETTER_AUTH_URL.startsWith('https://')
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Production and multi-host authentication require HTTPS origins',
        path: ['BETTER_AUTH_URL'],
      })
    }

    if (
      env.NODE_ENV === 'production'
      && env.CORS_ORIGINS.some(url => !url.startsWith('https://'))
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Production requires HTTPS origins',
        path: ['CORS_ORIGINS'],
      })
    }

    const smtpValues = [
      env.SMTP_FROM,
      env.SMTP_HOST,
      env.SMTP_PASSWORD,
      env.SMTP_PORT,
      env.SMTP_USER,
    ]

    if (isPartiallyConfigured(smtpValues)) {
      context.addIssue({
        code: 'custom',
        message:
          'Configure SMTP_FROM, SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASSWORD together',
        path: ['SMTP_HOST'],
      })
    }

    const storageValues = [
      env.STORAGE_ACCESS_KEY_ID,
      env.STORAGE_ENDPOINT,
      env.STORAGE_REGION,
      env.STORAGE_SECRET_ACCESS_KEY,
    ]

    if (isPartiallyConfigured(storageValues)) {
      context.addIssue({
        code: 'custom',
        message: 'Configure every STORAGE_* variable together',
        path: ['STORAGE_ENDPOINT'],
      })
    }

    if (env.NODE_ENV === 'production' && env.REDIS_URL === undefined) {
      context.addIssue({
        code: 'custom',
        message: 'REDIS_URL is required in production for shared rate limiting',
        path: ['REDIS_URL'],
      })
    }
  })

export type AppConfig = z.infer<typeof envSchema>
