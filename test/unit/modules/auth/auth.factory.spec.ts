import type { AppConfig } from '@/core/config/env'

import { randomBytes } from 'node:crypto'

import { ConfigService } from '@nestjs/config'
import { Pool } from 'pg'
import { afterAll, expect, it } from 'vitest'

import { envSchema } from '@/core/config/env'
import { createDatabase } from '@/db'
import { createAuth } from '@/modules/auth/auth.factory'

const pool = new Pool({ connectionString: 'postgresql://localhost:1/unused' })
const config = envSchema.parse({
  AUTH_SECRET: randomBytes(32).toString('hex'),
  BETTER_AUTH_SECONDARY_URL: 'https://api.chanyuxi.top',
  BETTER_AUTH_URL: 'https://api.chanyuxi.space',
  CORS_ORIGINS: 'https://chanyuxi.space,https://chanyuxi.top',
  DATABASE_URL: 'postgresql://localhost:1/unused',
})
const auth = createAuth(
  createDatabase(pool),
  new ConfigService<AppConfig, true>(config),
  null,
)

afterAll(() => pool.end())

it.each(['chanyuxi.space', 'chanyuxi.top'])('accepts the API host for %s', async (site) => {
  const response = await auth.handler(
    new Request(`https://api.${site}/api/auth/ok`, {
      headers: { host: `api.${site}`, origin: `https://${site}` },
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true })
})

it('rejects an unknown Host even with an allowed forwarded host', async () => {
  const req = new Request('https://unknown.example/api/auth/ok', {
    headers: { 'host': 'unknown.example', 'x-forwarded-host': 'api.chanyuxi.top' },
  })

  await expect(auth.handler(req)).rejects.toThrow(/allowed hosts/i)
})
