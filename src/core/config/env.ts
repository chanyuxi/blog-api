// TODO: 本文件建议改为 env-schema.ts
import { z } from 'zod'

import { trustProxySchema } from './trust-proxy'

const booleanStringSchema = z
  .enum(['true', 'false'])
  .transform(value => value === 'true')

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine(
    value => URL.parse(value)?.origin === value && !value.includes('*'),
    'Use an exact HTTP origin without a trailing slash',
  )

const storageOriginSchema = z.string()
  .transform(value => value.replace(/\/$/, ''))
  .pipe(originSchema)

const senderSchema = z.string().refine((value) => {
  const named = /^[\p{L}\p{N}][\p{L}\p{N} ._&'-]* <([^<>\s]+)>$/u.exec(value)

  return z.email().safeParse(named?.[1] ?? value).success
}, 'Use a single email address or Name <address>')

function isPartiallyConfigured(values: unknown[]) {
  const count = values.filter(value => value !== undefined).length

  return count > 0 && count < values.length
}

// Development .env files can leave the entire SMTP block blank.
function smtpSetting<T extends z.ZodType>(schema: T) {
  return z.preprocess(value => value === '' ? undefined : value, schema.optional())
}

export const envSchema = z
  .object({
    AI_API_KEY: z.string().optional(),
    AI_BASE_URL: z.url().optional(),
    AI_MODEL: z.string().default('gpt-4o-mini'),

    AUTH_SECRET: z
      .string()
      .min(32)
      // TODO: 移除，example 复制校验没必要，不要入侵业务代码
      .refine(
        value => !value.startsWith('replace-') && new Set(value).size >= 8,
        'Supply a randomly generated secret',
      ),
    BETTER_AUTH_SECONDARY_URL: originSchema
      .refine(
        url => url.startsWith('https://'),
        'The second API origin requires HTTPS',
      )
      .optional(),
    BETTER_AUTH_URL: originSchema.default('http://localhost:3000'),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform(value => value.split(',').map(part => part.trim()))
      .pipe(z.array(originSchema)),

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

    S3_ACCESS_KEY_ID: z.string().trim().optional(),
    S3_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/).optional(),
    S3_ENDPOINT: storageOriginSchema.optional(),
    S3_PUBLIC_URL: storageOriginSchema.optional(),
    S3_REGION: z.string().trim().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().trim().optional(),

    SMTP_FROM: smtpSetting(senderSchema),
    SMTP_HOST: smtpSetting(z.literal('smtp.resend.com')),
    SMTP_PASSWORD: smtpSetting(z.string().trim().min(1)),
    SMTP_PORT: smtpSetting(z.coerce.number().int().min(1).max(65_535)),
    SMTP_SECURE: smtpSetting(booleanStringSchema),
    SMTP_USER: smtpSetting(z.literal('resend')),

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

    if (env.NODE_ENV === 'production') {
      for (const key of ['SMTP_FROM', 'SMTP_HOST', 'SMTP_PASSWORD', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER'] as const) {
        if (env[key] === undefined) {
          context.addIssue({
            code: 'custom',
            message: `${key} is required for Resend in production`,
            path: [key],
          })
        }
      }
    }

    const storageValues = [
      env.S3_ACCESS_KEY_ID,
      env.S3_BUCKET,
      env.S3_ENDPOINT,
      env.S3_PUBLIC_URL,
      env.S3_REGION,
      env.S3_SECRET_ACCESS_KEY,
    ]

    // A local template may leave both keys blank until the bucket is ready.
    const pendingKeys = env.NODE_ENV !== 'production'
      && env.S3_ACCESS_KEY_ID === '' && env.S3_SECRET_ACCESS_KEY === ''

    if (isPartiallyConfigured(storageValues) || (!pendingKeys && storageValues.includes(''))) {
      context.addIssue({
        code: 'custom',
        message: 'Configure all six S3_* settings together, including both keys',
        path: ['S3_ENDPOINT'],
      })
    }

    if (env.NODE_ENV === 'production') {
      for (const key of ['S3_ENDPOINT', 'S3_PUBLIC_URL'] as const) {
        if (env[key]?.startsWith('http://')) {
          context.addIssue({
            code: 'custom',
            message: 'Production storage requires HTTPS',
            path: [key],
          })
        }
      }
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
