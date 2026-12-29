import type { NestExpressApplication } from '@nestjs/platform-express'

import { randomBytes } from 'node:crypto'

import { ApiErrorCode, apiErrorResponseSchema } from '@chanyuxi/blog-contracts/api'
import { Logger } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { configureApp } from '@/core/bootstrap/configure-app'
import { ChatService, ChatUnavailableError } from '@/modules/chat/chat.service'

let app: NestExpressApplication

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'test')
  vi.stubEnv('LOG_LEVEL', 'fatal')
  vi.stubEnv('REDIS_URL', undefined)
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost:1/unused')
  vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'))
  vi.stubEnv('CORS_ORIGINS', 'http://localhost:5173')
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000')
  vi.stubEnv('BETTER_AUTH_SECONDARY_URL', undefined)

  const { AppModule } = await import('@/app.module')
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile()

  app = module.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  })

  configureApp(app)
  await app.init()
}, 90000)

afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
})

it('correlates the liveness envelope and request header', async () => {
  const result = await request(app.getHttpServer())
    .get('/api/health/live')
    .expect(200)
    .expect('Cache-Control', 'no-store')

  expect(result.body).toEqual({
    data: { status: 'ok' },
    meta: { requestId: result.headers['x-request-id'] },
  })
})

it('preserves Better Auth native output and credentials policy', async () => {
  const result = await request(app.getHttpServer())
    .get('/api/auth/ok')
    .set('Origin', 'http://localhost:5173')
    .expect(200)
    .expect('Access-Control-Allow-Credentials', 'true')

  expect(result.body).toEqual({ ok: true })
})

it('requires a session on author routes', async () => {
  const result = await request(app.getHttpServer()).get('/api/me/posts').expect(401)

  expect(apiErrorResponseSchema.parse(result.body).error.code).toBe(ApiErrorCode.Unauthenticated)
  await request(app.getHttpServer()).get('/api/me').expect(401)
  await request(app.getHttpServer())
    .put('/api/me/profile')
    .send({ bio: 'Bio' })
    .expect(401)
})

it('requires a session for likes and comments writes', async () => {
  const server = app.getHttpServer()

  await request(server).get('/api/posts/hello/like').expect(401)
  await request(server).put('/api/posts/hello/like').expect(401)
  await request(server).delete('/api/posts/hello/like').expect(401)
  await request(server)
    .post('/api/posts/hello/comments')
    .send({ body: 'Hello' })
    .expect(401)
  await request(server)
    .delete('/api/posts/hello/comments/00000000-0000-4000-8000-000000000000')
    .expect(401)
})

it('validates public interaction queries before querying the database', async () => {
  const result = await request(app.getHttpServer())
    .get('/api/posts/hello/comments?limit=999')
    .expect(400)
  const { error } = apiErrorResponseSchema.parse(result.body)

  expect(error.code).toBe(ApiErrorCode.InvalidRequest)
  expect(error.fields).toContainEqual(
    expect.objectContaining({ path: 'limit' }),
  )

  const cursorResult = await request(app.getHttpServer())
    .get('/api/posts/hello/comments?cursor=bad')
    .expect(400)
  const cursorError = apiErrorResponseSchema.parse(cursorResult.body)

  expect(cursorError.error.code).toBe(ApiErrorCode.InvalidRequest)
  expect(cursorError.error.fields).toBeUndefined()
})

it('rejects untrusted writes', async () => {
  for (const [header, value] of [
    ['Origin', 'https://untrusted.example'],
    ['Sec-Fetch-Site', 'cross-site'],
  ] as const) {
    const result = await request(app.getHttpServer())
      .post('/api/site/views')
      .set(header, value)
      .send({})
      .expect(403)
      .expect('Cache-Control', 'no-store')

    expect(result.body).toMatchObject({
      error: { code: ApiErrorCode.Forbidden },
      meta: { requestId: result.headers['x-request-id'] },
    })
  }
})

it('validates public endpoints before querying the database', async () => {
  const result = await request(app.getHttpServer())
    .post('/api/site/likes')
    .send({ increment: -1 })
    .expect(400)
  const { error, meta } = apiErrorResponseSchema.parse(result.body)

  expect(error.code).toBe(ApiErrorCode.InvalidRequest)
  expect(meta.requestId).toBe(result.headers['x-request-id'])
  expect(error.fields).toContainEqual(
    expect.objectContaining({ path: 'increment' }),
  )

  await request(app.getHttpServer()).get('/api/posts?limit=999').expect(400)

  const postCursorResult = await request(app.getHttpServer())
    .get('/api/posts?cursor=bad')
    .expect(400)
  const postCursorError = apiErrorResponseSchema.parse(postCursorResult.body)

  expect(postCursorError.error.code).toBe(ApiErrorCode.InvalidRequest)
})

it('rejects malformed and oversized JSON before handling likes', async () => {
  for (const [body, status, code] of [
    ['{', 400, ApiErrorCode.InvalidRequest],
    ['a'.repeat(1_048_577), 413, ApiErrorCode.PayloadTooLarge],
  ] as const) {
    const response = await request(app.getHttpServer())
      .post('/api/site/likes')
      .type('json')
      .send(body)
      .expect(status)
    const result = apiErrorResponseSchema.parse(response.body)

    expect(result.error.code).toBe(code)
    expect(result.meta.requestId).toBe(response.headers['x-request-id'])
  }
})

it('reports chat failures and limits requests after six attempts', async ({ onTestFinished }) => {
  const server = app.getHttpServer()
  const body = { messages: [{ content: 'Hello', role: 'user' }] }

  onTestFinished(() => {
    vi.restoreAllMocks()
  })
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
  vi.spyOn(app.get(ChatService), 'streamChat')
    .mockRejectedValueOnce(new ChatUnavailableError())
    .mockRejectedValueOnce(new Error('Upstream failed'))

  for (const [status, code] of [
    [503, ApiErrorCode.ServiceUnavailable],
    [502, ApiErrorCode.BadGateway],
  ] as const) {
    const result = await request(server).post('/api/chat').send(body).expect(status)

    expect(apiErrorResponseSchema.parse(result.body).error.code).toBe(code)
  }

  for (let i = 0; i < 4; i++) {
    const result = await request(server).post('/api/chat').send({}).expect(400)

    expect(apiErrorResponseSchema.parse(result.body).error.code).toBe(ApiErrorCode.InvalidRequest)
  }

  const limited = await request(server)
    .post('/api/chat')
    .send({})
    .expect(429)
    .expect('Retry-After', /^\d+$/)

  expect(apiErrorResponseSchema.parse(limited.body).error.code).toBe(ApiErrorCode.RateLimited)
})
