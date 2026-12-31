import { randomBytes } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { envSchema } from '@/core/config/env'

const local = {
  AUTH_SECRET: randomBytes(32).toString('hex'),
  DATABASE_URL: 'postgresql://localhost/blog',
}

const production = {
  ...local,
  BETTER_AUTH_URL: 'https://api.example.com',
  CORS_ORIGINS: 'https://example.com',
  NODE_ENV: 'production',
  REDIS_URL: 'redis://localhost:6379',
}

const resend = {
  SMTP_FROM: 'Jasonx Blog <noreply@mail.chanyuxi.top>',
  SMTP_HOST: 'smtp.resend.com',
  SMTP_PASSWORD: 'test-password',
  SMTP_PORT: '465',
  SMTP_SECURE: 'true',
  SMTP_USER: 'resend',
}

const storage = {
  S3_ACCESS_KEY_ID: 'test-id',
  S3_BUCKET: 'blog-assets',
  S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
  S3_PUBLIC_URL: 'https://static.chanyuxi.top',
  S3_REGION: 'auto',
  S3_SECRET_ACCESS_KEY: 'test-secret',
}

describe('environment configuration', () => {
  it('allows local development without Redis or SMTP', () => {
    expect(envSchema.parse(local)).toMatchObject({
      CORS_ORIGINS: ['http://localhost:5173'],
      DB_POOL_MAX: 8,
      HOST: '127.0.0.1',
      TRUST_PROXY: ['loopback'],
    })
  })

  it('accepts an explicit listen host for containers', () => {
    expect(envSchema.parse({ ...local, HOST: '0.0.0.0' }).HOST).toBe(
      '0.0.0.0',
    )
  })

  it('requires HTTPS origins and Redis in production', () => {
    const result = envSchema.safeParse({ ...local, NODE_ENV: 'production' })

    expect(result.error?.issues.map(i => i.path[0])).toEqual(
      expect.arrayContaining(['REDIS_URL', 'CORS_ORIGINS', 'BETTER_AUTH_URL']),
    )
  })

  it('accepts a blank development SMTP block', () => {
    const blank = Object.fromEntries(Object.keys(resend).map(key => [key, '']))

    expect(envSchema.parse({ ...local, ...blank }).SMTP_HOST).toBeUndefined()
  })

  it('requires Resend in production', () => {
    const result = envSchema.safeParse(production)

    expect(result.error?.issues.map(issue => issue.path[0])).toEqual(Object.keys(resend))
  })

  it.each([
    { SMTP_FROM: undefined },
    { SMTP_HOST: 'smtp.example.com' },
    { SMTP_PASSWORD: '  ' },
    { SMTP_PORT: undefined },
    { SMTP_SECURE: undefined },
    { SMTP_USER: 'other' },
  ])('rejects invalid Resend settings in production %j', (override) => {
    expect(envSchema.safeParse({ ...production, ...resend, ...override }).success).toBe(false)
  })

  it('accepts the Resend sender and normalizes the two R2 origins', () => {
    const config = envSchema.parse({
      ...production,
      ...resend,
      ...storage,
      S3_ENDPOINT: `${storage.S3_ENDPOINT}/`,
      S3_PUBLIC_URL: `${storage.S3_PUBLIC_URL}/`,
    })

    expect(config).toMatchObject({
      ...storage,
      SMTP_FROM: resend.SMTP_FROM,
      SMTP_PORT: 465,
      SMTP_SECURE: true,
    })
  })

  it.each([
    'Jasonx Blog <invalid>',
    'Jasonx Blog <sender@example.com>, other@example.com',
    'Jasonx Blog <sender@example.com>\r\nBcc: other@example.com',
  ])('rejects an invalid or multi-address sender %j', (from) => {
    expect(envSchema.safeParse({ ...local, ...resend, SMTP_FROM: from }).success).toBe(false)
  })

  it('allows pending keys only outside production and rejects a single R2 key', () => {
    const pending = { ...storage, S3_ACCESS_KEY_ID: '', S3_SECRET_ACCESS_KEY: '' }
    const pendingMail = { ...resend, SMTP_PASSWORD: '' }

    expect(envSchema.safeParse({ ...local, ...pending, ...pendingMail }).success).toBe(true)
    expect(envSchema.safeParse({ ...production, ...resend, ...pending }).success).toBe(false)
    expect(envSchema.safeParse({ ...production, ...pendingMail }).success).toBe(false)
    expect(envSchema.safeParse({ ...local, ...storage, S3_ACCESS_KEY_ID: '' }).success).toBe(false)
    expect(envSchema.safeParse({ ...local, ...storage, S3_SECRET_ACCESS_KEY: '' }).success).toBe(false)
  })

  it('reports invalid origins as configuration issues', () => {
    const result = envSchema.safeParse({ ...local, CORS_ORIGINS: 'invalid' })

    expect(result.error?.issues[0]?.path).toEqual(['CORS_ORIGINS', 0])
  })

  it('requires two exact HTTPS origins for multi-host authentication', () => {
    const dual = {
      ...local,
      BETTER_AUTH_SECONDARY_URL: 'https://api.chanyuxi.top',
      BETTER_AUTH_URL: 'https://api.chanyuxi.space',
    }

    expect(envSchema.parse(dual)).toMatchObject(dual)

    for (const override of [
      { BETTER_AUTH_SECONDARY_URL: 'http://api.chanyuxi.top' },
      { BETTER_AUTH_SECONDARY_URL: 'https://*.chanyuxi.top' },
      { BETTER_AUTH_URL: 'http://api.chanyuxi.space' },
      { BETTER_AUTH_URL: 'https://*.chanyuxi.space' },
    ]) {
      expect(envSchema.safeParse({ ...dual, ...override }).success).toBe(false)
    }
  })

  it.each([
    { S3_BUCKET: 'blog-assets/avatars' },
    { S3_ENDPOINT: 'http://example.com' },
    { S3_PUBLIC_URL: undefined },
    { S3_PUBLIC_URL: 'http://static.example.com' },
    { S3_PUBLIC_URL: 'https://static.example.com/assets' },
    { S3_PUBLIC_URL: 'https://static.example.com?query=true' },
    { S3_PUBLIC_URL: 'https://secret@static.example.com' },
    { S3_REGION: undefined },
  ])('rejects invalid production storage settings %j', (override) => {
    expect(envSchema.safeParse({ ...production, ...resend, ...storage, ...override }).success).toBe(false)
  })

  it('rejects partial AI provider settings', () => {
    expect(
      envSchema.safeParse({ ...local, AI_API_KEY: 'secret-key' }).success,
    ).toBe(false)
  })
})
