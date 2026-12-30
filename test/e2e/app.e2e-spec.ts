import type { SessionRequest } from '@/modules/auth/interface'
import type { NestExpressApplication } from '@nestjs/platform-express'

import { randomBytes, randomUUID } from 'node:crypto'

import { ApiErrorCode, apiErrorResponseSchema } from '@chanyuxi/blog-contracts/api'
import { commentListSchema, commentReplyListSchema, commentSchema } from '@chanyuxi/blog-contracts/interactions'
import { postDetailSchema, postEditorSchema, postSummarySchema } from '@chanyuxi/blog-contracts/posts'
import { Logger } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'

import { configureApp } from '@/core/bootstrap/configure-app'
import { SessionGuard } from '@/modules/auth/session/guard'
import { BETTER_AUTH_TOKEN } from '@/modules/auth/tokens'
import { ChatService, ChatUnavailableError } from '@/modules/chat/services/chat'
import * as healthQueries from '@/modules/health/repository/sql/queries'
import { CommentsService } from '@/modules/interactions/services/comments'
import { PostLikesService } from '@/modules/interactions/services/post-likes'
import { toPostDetail, toPostEditor, toPostSummary } from '@/modules/posts/mapper'
import { AuthorPostsService } from '@/modules/posts/services/author'
import { PublicPostsService } from '@/modules/posts/services/public'
import { SiteStatsService } from '@/modules/site-stats/services/stats'
import { UserProfilesService } from '@/modules/user-profiles/services/profile'

import { makeDetail } from '../unit/modules/posts/fixtures'

let app: NestExpressApplication
const postId = randomUUID()

function signIn(userId: string) {
  vi.spyOn(app.get(SessionGuard), 'canActivate').mockImplementation(async (context) => {
    context.switchToHttp().getRequest<SessionRequest>().identity = {
      email: 'author@example.com',
      id: userId,
      name: 'Author',
    }

    return true
  })
}

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'test')
  vi.stubEnv('LOG_LEVEL', 'fatal')
  vi.stubEnv('REDIS_URL', undefined)
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost:1/unused')
  vi.stubEnv('AUTH_SECRET', randomBytes(32).toString('hex'))
  vi.stubEnv('CORS_ORIGINS', 'http://localhost:5173')
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000')
  vi.stubEnv('BETTER_AUTH_SECONDARY_URL', undefined)

  const { AppModule } = await import('@/module')
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile()

  app = module.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  })

  configureApp(app)
  await app.init()
}, 90000)

afterEach(() => {
  vi.restoreAllMocks()
})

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

it('reports readiness separately from liveness when PostgreSQL fails', async () => {
  const server = app.getHttpServer()

  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
  vi.spyOn(healthQueries, 'pingDatabase')
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('database unavailable'))

  const ready = await request(server).get('/api/health/ready').expect(200)

  expect(ready.body.data).toEqual({
    dependencies: { postgres: 'ok', redis: 'disabled' },
    status: 'ok',
  })

  const failed = await request(server).get('/api/health/ready').expect(503)

  expect(apiErrorResponseSchema.parse(failed.body).error.code)
    .toBe(ApiErrorCode.ServiceUnavailable)

  await request(server).get('/api/health/live').expect(200)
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

it('returns 201 for both creating and publishing a draft', async () => {
  const server = app.getHttpServer()
  const posts = app.get(AuthorPostsService)
  const draft = makeDetail({ id: randomUUID() })

  signIn(draft.author.id)
  vi.spyOn(posts, 'create').mockResolvedValueOnce(toPostEditor(draft))
  vi.spyOn(posts, 'publish').mockResolvedValueOnce(
    toPostSummary({ ...draft, publishedAt: new Date(), status: 'published' }),
  )

  const created = await request(server)
    .post('/api/me/posts')
    .send({ title: draft.title })
    .expect(201)

  expect(postEditorSchema.strict().parse(created.body.data)).toMatchObject({ id: draft.id, status: 'draft' })
  expect(posts.create).toHaveBeenCalledWith(draft.author.id, { title: draft.title })

  const published = await request(server)
    .post(`/api/me/posts/${draft.id}/publish`)
    .send({ version: draft.version })
    .expect(201)

  expect(postSummarySchema.strict().parse(published.body.data)).toMatchObject({ id: draft.id, status: 'published' })
})

it('uses the post UUID for details, comments and likes and keeps the comment ID separate', async () => {
  const server = app.getHttpServer()
  const posts = app.get(PublicPostsService)
  const comments = app.get(CommentsService)
  const likes = app.get(PostLikesService)
  const post = makeDetail({ id: postId, publishedAt: new Date(), status: 'published' })
  const commentId = randomUUID()

  vi.spyOn(posts, 'getPublic').mockResolvedValueOnce(toPostDetail(post, []))
  vi.spyOn(comments, 'list').mockResolvedValueOnce({ items: [], nextCursor: null })
  vi.spyOn(comments, 'delete').mockResolvedValueOnce({ id: commentId })
  vi.spyOn(likes, 'like').mockResolvedValueOnce({ likeCount: 1, liked: true })

  const result = await request(server).get(`/api/posts/${postId}`).expect(200)

  expect(postDetailSchema.strict().parse(result.body.data).id).toBe(postId)
  expect(posts.getPublic).toHaveBeenCalledWith(postId)

  await request(server).get(`/api/posts/${postId}/comments?limit=5`).expect(200)
  expect(comments.list).toHaveBeenCalledWith(postId, { limit: 5 }, undefined)

  signIn(post.author.id)
  await request(server).put(`/api/posts/${postId}/like`).expect(200)
  expect(likes.like).toHaveBeenCalledWith(post.author.id, postId)
  await request(server)
    .delete(`/api/posts/${postId.toUpperCase()}/comments/${commentId}`)
    .expect(200)

  expect(comments.delete).toHaveBeenCalledWith(post.author.id, postId, commentId)
})

it('returns viewer-specific likes on both public comment routes and serializes a reply', async () => {
  const comments = app.get(CommentsService)
  const server = app.getHttpServer()
  const path = `/api/posts/${postId}/comments`
  const rootId = randomUUID()
  const user = { email: 'author@example.com', id: randomUUID(), name: 'Author' }
  const author = { avatarUrl: null, displayName: user.name, id: user.id }
  const reply = {
    author,
    body: 'Hello',
    createdAt: new Date().toISOString(),
    id: randomUUID(),
    likeCount: 1,
    liked: true,
    replyTo: { author, id: rootId },
    rootId,
    updatedAt: new Date().toISOString(),
  }
  const root = {
    ...reply,
    id: rootId,
    replies: [reply],
    repliesNextCursor: null,
    replyCount: 1,
    replyTo: null,
    rootId: null,
  }

  vi.spyOn(comments, 'listReplies')
    .mockResolvedValueOnce({ items: [], nextCursor: null })
    .mockResolvedValueOnce({ items: [reply], nextCursor: null })

  await request(server).get(`${path}/${rootId}/replies`).expect(200)
  expect(comments.listReplies).toHaveBeenCalledWith(postId, rootId, { limit: 20 }, undefined)

  vi.spyOn(app.get(BETTER_AUTH_TOKEN).api, 'getSession').mockResolvedValue({ user })
  vi.spyOn(comments, 'list').mockResolvedValueOnce({ items: [root], nextCursor: null })
  vi.spyOn(comments, 'create').mockResolvedValueOnce(reply)

  const list = await request(server).get(path).expect(200).expect('Cache-Control', 'no-store')

  expect(commentListSchema.parse(list.body.data).items).toEqual([root])
  expect(comments.list).toHaveBeenCalledWith(postId, { limit: 20 }, user.id)

  const page = await request(server).get(`${path}/${rootId}/replies?limit=1&cursor=next`).expect(200)

  expect(commentReplyListSchema.parse(page.body.data).items).toEqual([reply])
  expect(comments.listReplies).toHaveBeenLastCalledWith(postId, rootId, { cursor: 'next', limit: 1 }, user.id)

  const created = await request(server).post(path).send({ body: ' Hello ', replyToId: rootId }).expect(201)

  expect(commentSchema.parse(created.body.data)).toEqual(reply)
  expect(comments.create).toHaveBeenCalledWith(user.id, postId, { body: 'Hello', replyToId: rootId })
  await request(server).post(path).send({ body: 'Old client', parentId: rootId }).expect(400)
  await request(server).post(path).send({ body: 'Wrong root', rootId }).expect(400)
  await request(server).post(path).send({ body: 'Wrong target', replyToId: 'invalid' }).expect(400)
})

it('likes and unlikes a comment for the signed-in user', async () => {
  const comments = app.get(CommentsService)
  const userId = randomUUID()
  const commentId = randomUUID()
  const path = `/api/posts/${postId}/comments/${commentId}/like`

  signIn(userId)
  vi.spyOn(comments, 'setLike')
    .mockResolvedValueOnce({ likeCount: 2, liked: true })
    .mockResolvedValueOnce({ likeCount: 1, liked: false })

  const liked = await request(app.getHttpServer()).put(path).expect(200)
  const removed = await request(app.getHttpServer()).delete(path).expect(200)

  expect(liked.body.data).toEqual({ likeCount: 2, liked: true })
  expect(removed.body.data).toEqual({ likeCount: 1, liked: false })
  expect(comments.setLike).toHaveBeenNthCalledWith(1, userId, postId, commentId, true)
  expect(comments.setLike).toHaveBeenNthCalledWith(2, userId, postId, commentId, false)
})

it('strips internal fields from nested post data before adding the response envelope', async () => {
  const post = toPostSummary(makeDetail({ id: postId, publishedAt: new Date(), status: 'published' }))
  const item = {
    ...post,
    author: { ...post.author, email: 'private@example.com' },
    contentMd: 'Private draft',
  }

  vi.spyOn(app.get(PublicPostsService), 'listPublished')
    .mockResolvedValueOnce({ items: [item], nextCursor: null })

  const response = await request(app.getHttpServer()).get('/api/posts').expect(200)

  expect(response.body).toEqual({
    data: { items: [post], nextCursor: null },
    meta: { requestId: response.headers['x-request-id'] },
  })
})

it('applies the shared profile response schema to the controller', async () => {
  const id = randomUUID()
  const profile = {
    avatarUrl: null,
    bio: null,
    displayName: 'Author',
    isProfileInitialized: false,
    role: 'user' as const,
  }
  const stored = { ...profile, userId: id }

  signIn(id)
  vi.spyOn(app.get(UserProfilesService), 'getProfile').mockResolvedValueOnce(stored)

  const response = await request(app.getHttpServer()).get('/api/me').expect(200)

  expect(response.body.data).toEqual({ email: 'author@example.com', id, name: 'Author', profile })
})

it('reports invalid service output as a server error without exposing validation details', async () => {
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
  vi.spyOn(app.get(SiteStatsService), 'getSiteLikes').mockResolvedValueOnce(-1)

  const response = await request(app.getHttpServer())
    .get('/api/site/likes')
    .expect(500)
    .expect('Cache-Control', 'no-store')

  expect(response.body).toEqual({
    error: { code: ApiErrorCode.InternalError, message: 'Unable to process the request' },
    meta: { requestId: response.headers['x-request-id'] },
  })
})

it('rejects invalid post and comment IDs before querying the database', async () => {
  const server = app.getHttpServer()

  await request(server).get('/api/posts/hello-world').expect(400)
  await request(server).get('/api/posts/hello-world/comments').expect(400)
  signIn(randomUUID())
  await request(server).put('/api/posts/hello-world/like').expect(400)
  await request(server).delete(`/api/posts/${postId}/comments/invalid`).expect(400)
  await request(server).get(`/api/posts/${postId}/comments/invalid/replies`).expect(400)
  await request(server).put(`/api/posts/${postId}/comments/invalid/like`).expect(400)
  await request(server).delete(`/api/posts/${postId}/comments/invalid/like`).expect(400)
})

it('requires a session for likes and comments writes', async () => {
  const server = app.getHttpServer()

  const path = `/api/posts/${postId}/comments/${randomUUID()}/like`

  await request(server).put(path).expect(401)
  await request(server).delete(path).expect(401)
  await request(server).get(`/api/posts/${postId}/like`).expect(401)
  await request(server).put(`/api/posts/${postId}/like`).expect(401)
  await request(server).delete(`/api/posts/${postId}/like`).expect(401)
  await request(server)
    .post(`/api/posts/${postId}/comments`)
    .send({ body: 'Hello' })
    .expect(401)

  await request(server)
    .delete(`/api/posts/${postId}/comments/${randomUUID()}`)
    .expect(401)
})

it('validates public interaction queries before querying the database', async () => {
  const result = await request(app.getHttpServer())
    .get(`/api/posts/${postId}/comments?limit=999`)
    .expect(400)
  const { error } = apiErrorResponseSchema.parse(result.body)

  expect(error.code).toBe(ApiErrorCode.InvalidRequest)
  expect(error.fields).toContainEqual(
    expect.objectContaining({ path: 'limit' }),
  )

  await request(app.getHttpServer())
    .get(`/api/posts/${postId}/comments/${randomUUID()}/replies?cursor=bad`)
    .expect(400)

  const cursorResult = await request(app.getHttpServer())
    .get(`/api/posts/${postId}/comments?cursor=bad`)
    .expect(400)
  const cursorError = apiErrorResponseSchema.parse(cursorResult.body)

  expect(cursorError.error.code).toBe(ApiErrorCode.InvalidRequest)
  expect(cursorError.error.fields).toBeUndefined()
})

it('returns 201 and the updated totals for site counter increments', async () => {
  const server = app.getHttpServer()
  const stats = app.get(SiteStatsService)

  vi.spyOn(stats, 'incrementSiteLikes').mockResolvedValueOnce(12)
  vi.spyOn(stats, 'recordView').mockResolvedValueOnce(34)

  const likes = await request(server)
    .post('/api/site/likes')
    .send({ increment: 2 })
    .expect(201)

  expect(likes.body.data).toEqual({ likes: 12 })

  const views = await request(server).post('/api/site/views').expect(201)

  expect(views.body.data).toEqual({ views: 34 })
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

it('streams chat with 201, reports failures and limits requests after six attempts', async () => {
  const server = app.getHttpServer()
  const body = { messages: [{ content: 'Hello', role: 'user' }] }
  const ndjson = '{"type":"done"}\n'

  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
  vi.spyOn(app.get(ChatService), 'streamChat')
    .mockResolvedValueOnce(new Blob([ndjson]).stream())
    .mockRejectedValueOnce(new ChatUnavailableError())
    .mockRejectedValueOnce(new Error('Upstream failed'))

  await request(server)
    .post('/api/chat')
    .send(body)
    .expect(201)
    .expect('Content-Type', /^application\/x-ndjson/)
    .expect('Cache-Control', 'no-store, no-transform')
    .expect('X-Accel-Buffering', 'no')
    .expect(ndjson)

  for (const [status, code] of [
    [503, ApiErrorCode.ServiceUnavailable],
    [502, ApiErrorCode.BadGateway],
  ] as const) {
    const result = await request(server).post('/api/chat').send(body).expect(status)

    expect(apiErrorResponseSchema.parse(result.body).error.code).toBe(code)
  }

  for (let i = 0; i < 3; i++) {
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
