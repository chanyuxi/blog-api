import type { AppConfig } from '@/core/config/env'

import { randomBytes } from 'node:crypto'

import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Pool } from 'pg'
import { afterAll, afterEach, expect, it, vi } from 'vitest'

import { envSchema } from '@/core/config/env'
import { createDatabase } from '@/db'
import { createEmailSender } from '@/modules/auth/adapters/email'
import { createAuth } from '@/modules/auth/factory'
import { toPasswordResetEmail } from '@/modules/auth/mapper'

const { createTransport, sendMail } = vi.hoisted(() => {
  const sendMail = vi.fn()

  return { createTransport: vi.fn(() => ({ sendMail })), sendMail }
})

vi.mock('nodemailer', () => ({ createTransport }))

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

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

function authWithSMTP(environment: AppConfig['NODE_ENV']) {
  const smtp = new ConfigService<AppConfig, true>({
    ...config,
    NODE_ENV: environment,
    SMTP_FROM: 'Jasonx Blog <noreply@mail.chanyuxi.top>',
    SMTP_HOST: 'smtp.resend.com',
    SMTP_PASSWORD: 'test-password',
    SMTP_PORT: 465,
    SMTP_SECURE: true,
    SMTP_USER: 'resend',
  })

  return { options: createAuth(createDatabase(pool), smtp, null).options, smtp }
}

const code = { email: 'reader@example.com', otp: '012345', type: 'email-verification' as const }
const reset = 'https://api.chanyuxi.space/api/auth/reset-password/test'

it('requires email verification without SMTP and never sends on password sign-in', () => {
  expect(auth.options.emailAndPassword.requireEmailVerification).toBe(true)
  expect(auth.options.emailVerification.sendOnSignUp).toBe(true)
  expect(auth.options.emailVerification).not.toHaveProperty('sendOnSignIn', true)
})

it('prints development codes and reset links even with SMTP configured', async () => {
  const log = vi.spyOn(Logger, 'log').mockImplementation(() => {})
  const { options, smtp } = authWithSMTP('development')

  await options.plugins[0]!.options.sendVerificationOTP(code)
  await createEmailSender(smtp)(code.email, toPasswordResetEmail(reset))

  expect(createTransport).not.toHaveBeenCalled()
  expect(log).toHaveBeenCalledWith(expect.stringContaining(code.otp), 'AuthEmail')
  expect(log).toHaveBeenCalledWith(expect.stringContaining(reset), 'AuthEmail')
})

it('neither prints nor sends real mail in tests', async () => {
  const log = vi.spyOn(Logger, 'log').mockImplementation(() => {})
  const { options } = authWithSMTP('test')

  await options.plugins[0]!.options.sendVerificationOTP(code)

  expect(createTransport).not.toHaveBeenCalled()
  expect(log).not.toHaveBeenCalled()
})

it('sends a simple English code and password reset link through Resend over TLS', async () => {
  const log = vi.spyOn(Logger, 'log').mockImplementation(() => {})
  const { options, smtp } = authWithSMTP('production')

  expect(options.emailAndPassword.requireEmailVerification).toBe(true)
  expect(options.plugins[0]!.options.storeOTP).toBe('hashed')
  expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
    auth: { pass: 'test-password', user: 'resend' },
    host: 'smtp.resend.com',
    port: 465,
    secure: true,
  }))

  await options.plugins[0]!.options.sendVerificationOTP(code)
  await createEmailSender(smtp)(code.email, toPasswordResetEmail(reset))

  expect(log).not.toHaveBeenCalled()
  expect(sendMail).toHaveBeenCalledTimes(2)
  expect(sendMail).toHaveBeenNthCalledWith(1, {
    from: 'Jasonx Blog <noreply@mail.chanyuxi.top>',
    html: expect.stringContaining('>012345</p>'),
    subject: 'Verify your email',
    text: expect.stringMatching(/012345\s+This code expires in 5 minutes/),
    to: code.email,
  })

  expect(sendMail).toHaveBeenNthCalledWith(2, {
    from: 'Jasonx Blog <noreply@mail.chanyuxi.top>',
    subject: 'Reset your password',
    text: `Reset your password\n\n${reset}`,
    to: code.email,
  })
})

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
