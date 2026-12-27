import { randomBytes } from 'node:crypto'

import {
  PostErrorCode,
  postListQuerySchema,
  postSlugSchema,
} from '@chanyuxi/blog-contracts/posts'
import { profileSetupRequestSchema } from '@chanyuxi/blog-contracts/profiles'
import { describe, expect, it } from 'vitest'

import { envSchema } from '@/core/config'
import { validate } from '@/core/http'
import { suffixPostSlug, toPostSlug } from '@/shared/utils/post-slug'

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

describe('blog configuration and contracts', () => {
  it('allows local development without Redis or SMTP', () => {
    expect(envSchema.parse(local)).toMatchObject({
      CORS_ORIGINS: ['http://localhost:5173'],
      DB_POOL_MAX: 8,
      HOST: '127.0.0.1',
      SMTP_SECURE: false,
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

  it('allows production without SMTP', () => {
    expect(envSchema.parse(production).SMTP_HOST).toBeUndefined()
  })

  it('accepts complete SMTP settings in production', () => {
    const config = envSchema.parse({
      ...production,
      SMTP_FROM: 'blog@example.com',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PASSWORD: 'test-password',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'blog@example.com',
    })

    expect(config).toMatchObject({ SMTP_PORT: 465, SMTP_SECURE: true })
  })

  it('rejects incomplete SMTP settings in production', () => {
    const result = envSchema.safeParse({ ...production, SMTP_HOST: 'smtp.example.com' })

    expect(result.error?.issues[0]?.path).toEqual(['SMTP_HOST'])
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

  it('rejects incomplete storage settings', () => {
    expect(
      envSchema.safeParse({ ...local, STORAGE_REGION: 'local' }).success,
    ).toBe(false)
  })

  it('rejects partial AI provider settings', () => {
    expect(
      envSchema.safeParse({ ...local, AI_API_KEY: 'secret-key' }).success,
    ).toBe(false)
  })

  it('validates TRUST_PROXY values', () => {
    for (const value of [
      'loopback',
      '127.0.0.1',
      '10.0.0.0/8',
      '2',
      'loopback, 10.0.0.1',
    ]) {
      expect(
        envSchema.safeParse({ ...local, TRUST_PROXY: value }).success,
      ).toBe(true)
    }

    for (const value of ['', 'everything', '10.0.0.0/33', 'not-an-ip']) {
      expect(
        envSchema.safeParse({ ...local, TRUST_PROXY: value }).success,
      ).toBe(false)
    }
  })

  it('normalizes trust proxy values into what Express accepts', () => {
    expect(
      envSchema.parse({ ...local, TRUST_PROXY: '2' }).TRUST_PROXY,
    ).toBe(2)
    expect(
      envSchema.parse({ ...local, TRUST_PROXY: 'true' }).TRUST_PROXY,
    ).toBe(true)
    expect(
      envSchema.parse({ ...local, TRUST_PROXY: 'loopback, 10.0.0.1' })
        .TRUST_PROXY,
    ).toEqual(['loopback', '10.0.0.1'])
    expect(
      envSchema.safeParse({ ...local, TRUST_PROXY: 'loopback, 2' }).success,
    ).toBe(false)
  })

  it('coerces valid pagination and preserves the invalid post error code', () => {
    const pipe = validate(postListQuerySchema, PostErrorCode.InvalidRequest)

    expect(pipe.transform({ limit: '8' }, { type: 'query' })).toMatchObject({
      limit: 8,
      search: '',
    })
    expect(
      pipe.transform({ cursor: 'next-page', limit: '8' }, { type: 'query' }),
    ).toMatchObject({ cursor: 'next-page', limit: 8 })
    expect(() =>
      pipe.transform({ limit: '0' }, { type: 'query' }),
    ).toThrowError(expect.objectContaining({ code: 'POST_INVALID' }))
  })

  it('keeps roles out of client profile updates', () => {
    expect(
      profileSetupRequestSchema.parse({ bio: ' Hello ', role: 'owner' }),
    ).toEqual({ bio: 'Hello' })
  })

  it('keeps generated slugs editable after adding a collision suffix', () => {
    const title = 'a'.repeat(77) + String.fromCodePoint(0x20000).repeat(10)
    const slug = toPostSlug(title)

    expect(postSlugSchema.parse(slug)).toBe(slug)

    const next = suffixPostSlug(slug, '2')

    expect(postSlugSchema.parse(next)).toBe(`${'a'.repeat(77)}-2`)
    expect(suffixPostSlug('a'.repeat(80), 'deadbeef')).toBe(
      `${'a'.repeat(71)}-deadbeef`,
    )
  })
})
