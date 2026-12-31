import type {
  CommentRecord,
  CommentsRepositoryPort,
  RootCommentRecord,
} from '@/modules/interactions/comments/interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { CommentsService } from '@/modules/interactions/services/comments'

const author = { avatarUrl: null, displayName: 'Author', id: 'user-1' }
const createdAt = new Date('2026-01-01T00:00:00.000Z')
const updatedAt = new Date('2026-01-02T00:00:00.000Z')

function createProfiles(): UserProfilesPort {
  return {
    getRole: vi.fn(),
  }
}

function createRepository(
  overrides: Partial<CommentsRepositoryPort> = {},
): CommentsRepositoryPort {
  return {
    createComment: vi.fn(),
    getCommentById: vi.fn(),
    isPublishedPost: vi.fn().mockResolvedValue(true),
    listBoostPreviews: vi.fn().mockResolvedValue([]),
    listReplies: vi.fn().mockResolvedValue([]),
    listReplyPreviews: vi.fn().mockResolvedValue([]),
    listTopLevelComments: vi.fn().mockResolvedValue([]),
    setLike: vi.fn(),
    softDeleteComment: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function createService(
  repository: CommentsRepositoryPort,
  profiles: UserProfilesPort = createProfiles(),
) {
  return new CommentsService(repository, profiles)
}

function makeComment(overrides: Partial<CommentRecord> = {}): CommentRecord {
  return {
    author,
    body: 'Hello',
    createdAt,
    deletedAt: null,
    entryId: 'entry-1',
    id: 'comment-1',
    likeCount: 0,
    liked: false,
    replyTo: null,
    rootId: null,
    updatedAt,
    ...overrides,
  }
}

function makeRoot(overrides: Partial<RootCommentRecord>): RootCommentRecord {
  return { ...makeComment(), boostCount: 0, replyCount: 0, ...overrides }
}

describe('comments service', () => {
  it('creates a top-level comment and returns the author view', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.createComment).mockResolvedValue(makeComment())

    const service = createService(repository, profiles)

    await expect(
      service.create('user-1', 'entry-1', { body: 'Hello' }),
    ).resolves.toEqual({
      author,
      body: 'Hello',
      createdAt: createdAt.toISOString(),
      id: 'comment-1',
      likeCount: 0,
      liked: false,
      replyTo: null,
      rootId: null,
      updatedAt: updatedAt.toISOString(),
    })

    expect(profiles.getRole).not.toHaveBeenCalled()
    expect(repository.createComment).toHaveBeenCalledWith({
      authorId: 'user-1',
      body: 'Hello',
      entryId: 'entry-1',
      replyToId: null,
    })
  })

  it('keeps a nested target distinct from the thread root', async () => {
    const repository = createRepository()
    const replyTo = { ...author, authorId: author.id, id: 'comment-2' }

    vi.mocked(repository.createComment).mockResolvedValue(
      makeComment({ id: 'comment-3', replyTo, rootId: 'comment-1' }),
    )

    const result = await createService(repository).create('user-1', 'entry-1', {
      body: 'Reply',
      replyToId: 'comment-2',
    })

    expect(repository.createComment).toHaveBeenCalledWith({
      authorId: 'user-1', body: 'Reply', entryId: 'entry-1', replyToId: 'comment-2',
    })

    expect(result.replyTo).toEqual({ author, id: 'comment-2' })
    expect(result.rootId).toBe('comment-1')
  })

  it('reports the field for a hidden or missing reply target', async () => {
    const repository = createRepository()

    vi.mocked(repository.createComment).mockResolvedValue('targetNotFound')

    await expect(createService(repository).create('user-1', 'entry-1', {
      body: 'Reply', replyToId: 'comment-1',
    })).rejects.toMatchObject({
      code: ApiErrorCode.InvalidRequest,
      fields: [{ code: ApiErrorCode.NotFound, path: 'replyToId' }],
      status: 400,
    })
  })

  it('maps unavailable posts and like targets to 404', async () => {
    const repository = createRepository()
    const service = createService(repository)

    vi.mocked(repository.createComment).mockResolvedValue('postNotFound')
    await expect(service.create('user-1', 'missing', { body: 'Hello' })).rejects.toMatchObject({ status: 404 })
    await expect(service.setLike('user-1', 'entry-1', 'missing', true)).rejects.toMatchObject({ status: 404 })
  })

  it('lets the author delete their own comment', async () => {
    const repository = createRepository()

    vi.mocked(repository.getCommentById).mockResolvedValue(makeComment())

    const service = createService(repository)

    await expect(
      service.delete('user-1', 'entry-1', 'comment-1'),
    ).resolves.toEqual({ id: 'comment-1' })

    expect(repository.softDeleteComment).toHaveBeenCalledWith(
      'entry-1',
      'comment-1',
    )
  })

  it('lets administrators delete another author comment', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.getCommentById).mockResolvedValue(
      makeComment({ author: { ...author, id: 'user-2' } }),
    )

    vi.mocked(profiles.getRole).mockResolvedValue('admin')

    const service = createService(repository, profiles)

    await expect(
      service.delete('user-1', 'entry-1', 'comment-1'),
    ).resolves.toEqual({ id: 'comment-1' })

    expect(repository.softDeleteComment).toHaveBeenCalled()
  })

  it('prevents regular users from deleting someone else comment', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.getCommentById).mockResolvedValue(
      makeComment({ author: { ...author, id: 'user-2' } }),
    )

    vi.mocked(profiles.getRole).mockResolvedValue('user')

    const service = createService(repository, profiles)

    await expect(
      service.delete('user-1', 'entry-1', 'comment-1'),
    ).rejects.toMatchObject({
      code: ApiErrorCode.Forbidden,
      status: 403,
    })

    expect(repository.softDeleteComment).not.toHaveBeenCalled()
  })

  it('keeps repeated deletes idempotent', async () => {
    const repository = createRepository()

    vi.mocked(repository.getCommentById).mockResolvedValue(
      makeComment({ deletedAt: createdAt }),
    )

    const service = createService(repository)

    await expect(
      service.delete('user-1', 'entry-1', 'comment-1'),
    ).resolves.toEqual({ id: 'comment-1' })

    expect(repository.softDeleteComment).not.toHaveBeenCalled()
  })

  it('rejects deleting a comment that belongs to another post', async () => {
    const repository = createRepository()

    vi.mocked(repository.getCommentById).mockResolvedValue(
      makeComment({ entryId: 'entry-2' }),
    )

    const service = createService(repository)

    await expect(
      service.delete('user-1', 'entry-1', 'comment-1'),
    ).rejects.toMatchObject({
      code: ApiErrorCode.NotFound,
      status: 404,
    })

    expect(repository.softDeleteComment).not.toHaveBeenCalled()
  })

  it('pages top-level comments and attaches replies', async () => {
    const repository = createRepository()
    const first = makeRoot({
      id: '00000000-0000-4000-8000-000000000001',
    })
    const second = makeRoot({
      createdAt: new Date('2026-01-01T00:00:01.000Z'),
      id: '00000000-0000-4000-8000-000000000002',
    })
    const third = makeRoot({
      createdAt: new Date('2026-01-01T00:00:02.000Z'),
      id: '00000000-0000-4000-8000-000000000003',
      replyCount: 1,
    })

    vi.mocked(repository.listTopLevelComments).mockResolvedValue([
      third,
      second,
      first,
    ])

    vi.mocked(repository.listReplyPreviews).mockResolvedValue([
      makeComment({
        body: 'Reply',
        id: '00000000-0000-4000-8000-000000000004',
        rootId: third.id,
      }),
    ])

    const service = createService(repository)

    const result = await service.list('entry-1', { limit: 2 })

    expect(result.items.map(item => item.id)).toEqual([third.id, second.id])
    expect(result.items[0]?.replies.map(reply => reply.id)).toEqual([
      '00000000-0000-4000-8000-000000000004',
    ])

    expect(repository.listBoostPreviews).toHaveBeenCalledTimes(1)
    expect(repository.listBoostPreviews).toHaveBeenCalledWith('entry-1', [third.id, second.id], undefined)
    expect(repository.listReplyPreviews).toHaveBeenCalledWith('entry-1', [third.id, second.id], undefined)
    expect(result.items[0]).toMatchObject({ repliesNextCursor: null, replyCount: 1 })
    const legacyCursor = Buffer.from(`${second.createdAt.toISOString()}|${second.id}`).toString('base64url')

    expect(result.nextCursor).toBe(legacyCursor)

    vi.mocked(repository.listTopLevelComments).mockResolvedValueOnce([first])
    const lastPage = await service.list('entry-1', { cursor: legacyCursor, limit: 2 })

    expect(lastPage.items.map(item => item.id)).toEqual([first.id])
    expect(lastPage.nextCursor).toBeNull()
    expect(repository.listTopLevelComments).toHaveBeenLastCalledWith(
      'entry-1',
      3,
      { createdAt: second.createdAt, id: second.id },
      undefined,
    )
  })

  it('continues each preview with its own cursor and passes through the viewer', async () => {
    const repository = createRepository()
    const service = createService(repository)
    const rootId = '00000000-0000-4000-8000-000000000011'
    const preview = makeComment({ id: '00000000-0000-4000-8000-000000000012', rootId })
    const reply = makeComment({ id: '00000000-0000-4000-8000-000000000013', liked: true, rootId })

    vi.mocked(repository.listTopLevelComments).mockResolvedValue([makeRoot({ id: rootId, replyCount: 2 })])
    vi.mocked(repository.listReplyPreviews).mockResolvedValue([preview])
    vi.mocked(repository.listReplies).mockResolvedValue([reply, preview])

    const page = await service.list('entry-1', { limit: 1 }, author.id)
    const cursor = page.items[0]?.repliesNextCursor ?? undefined

    expect(cursor).toBeTruthy()
    await expect(service.listReplies('entry-1', preview.id, { cursor, limit: 1 }))
      .rejects.toMatchObject({ status: 400 })

    expect(repository.listReplies).not.toHaveBeenCalled()

    const next = await service.listReplies('entry-1', rootId, { cursor, limit: 1 }, author.id)

    expect(repository.listReplies).toHaveBeenCalledWith('entry-1', rootId, 2, { createdAt, id: preview.id }, author.id)
    expect(next.items).toMatchObject([{ id: reply.id, liked: true }])
    expect(next.nextCursor).toBeTruthy()
  })

  it('skips replies when there are no visible roots', async () => {
    const repository = createRepository()

    await expect(createService(repository).list('entry-1', { limit: 2 }))
      .resolves.toEqual({ items: [], nextCursor: null })

    expect(repository.listReplyPreviews).not.toHaveBeenCalled()
  })

  it('rejects malformed comment cursors before querying', async () => {
    const repository = createRepository()

    const service = createService(repository)

    await expect(
      service.list('entry-1', { cursor: 'not-a-cursor', limit: 20 }),
    ).rejects.toMatchObject({
      code: ApiErrorCode.InvalidRequest,
      status: 400,
    })

    expect(repository.isPublishedPost).not.toHaveBeenCalled()
    expect(repository.listTopLevelComments).not.toHaveBeenCalled()
  })

  it('hides comments under unknown or unpublished posts', async () => {
    const repository = createRepository({
      isPublishedPost: vi.fn().mockResolvedValue(false),
    })

    const service = createService(repository)

    await expect(service.list('missing', { limit: 20 })).rejects.toMatchObject(
      {
        code: ApiErrorCode.NotFound,
        status: 404,
      },
    )
  })
})
