import type {
  CommentRecord,
  CommentsRepositoryPort,
} from '@/modules/interactions/comments/interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { CommentsService } from '@/modules/interactions/comments/service'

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
    findActiveRootComment: vi.fn(),
    getCommentById: vi.fn(),
    isPublishedPost: vi.fn().mockResolvedValue(true),
    listReplies: vi.fn().mockResolvedValue([]),
    listTopLevelComments: vi.fn().mockResolvedValue([]),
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
    authorId: 'user-1',
    body: 'Hello',
    createdAt,
    deletedAt: null,
    entryId: 'entry-1',
    id: 'comment-1',
    parentId: null,
    updatedAt,
    ...overrides,
  }
}

describe('comments service', () => {
  it('creates a top-level comment and returns the author view', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.createComment).mockResolvedValue('comment-1')
    vi.mocked(repository.getCommentById).mockResolvedValue(makeComment())

    const service = createService(repository, profiles)

    await expect(
      service.create('user-1', 'entry-1', { body: 'Hello' }),
    ).resolves.toEqual({
      author,
      body: 'Hello',
      createdAt: createdAt.toISOString(),
      id: 'comment-1',
      parentId: null,
      updatedAt: updatedAt.toISOString(),
    })

    expect(profiles.getRole).not.toHaveBeenCalled()
    expect(repository.isPublishedPost).toHaveBeenCalledWith('entry-1')
    expect(repository.createComment).toHaveBeenCalledWith({
      authorId: 'user-1',
      body: 'Hello',
      entryId: 'entry-1',
      parentId: null,
    })
  })

  it('creates a reply to an active top-level comment', async () => {
    const repository = createRepository()

    vi.mocked(repository.findActiveRootComment).mockResolvedValue({
      id: 'comment-1',
    })

    vi.mocked(repository.createComment).mockResolvedValue('comment-2')
    vi.mocked(repository.getCommentById).mockResolvedValue(
      makeComment({ id: 'comment-2', parentId: 'comment-1' }),
    )

    const service = createService(repository)

    await service.create('user-1', 'entry-1', {
      body: 'Reply',
      parentId: 'comment-1',
    })

    expect(repository.createComment).toHaveBeenCalledWith(
      expect.objectContaining({ parentId: 'comment-1' }),
    )
  })

  it('rejects replies to missing or nested comments', async () => {
    const repository = createRepository()

    vi.mocked(repository.findActiveRootComment).mockResolvedValue(undefined)

    const service = createService(repository)

    await expect(
      service.create('user-1', 'entry-1', {
        body: 'Reply',
        parentId: 'comment-1',
      }),
    ).rejects.toMatchObject({
      code: ApiErrorCode.InvalidRequest,
      fields: [{ code: ApiErrorCode.NotFound, path: 'parentId' }],
      status: 400,
    })

    expect(repository.createComment).not.toHaveBeenCalled()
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
      makeComment({ authorId: 'user-2' }),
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
      makeComment({ authorId: 'user-2' }),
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
    const first = makeComment({
      id: '00000000-0000-4000-8000-000000000001',
    })
    const second = makeComment({
      createdAt: new Date('2026-01-01T00:00:01.000Z'),
      id: '00000000-0000-4000-8000-000000000002',
    })
    const third = makeComment({
      createdAt: new Date('2026-01-01T00:00:02.000Z'),
      id: '00000000-0000-4000-8000-000000000003',
    })

    vi.mocked(repository.listTopLevelComments).mockResolvedValue([
      third,
      second,
      first,
    ])

    vi.mocked(repository.listReplies).mockResolvedValue([
      makeComment({
        body: 'Reply',
        id: '00000000-0000-4000-8000-000000000004',
        parentId: third.id,
      }),
    ])

    const service = createService(repository)

    const result = await service.list('entry-1', { limit: 2 })

    expect(result.items.map(item => item.id)).toEqual([third.id, second.id])
    expect(result.items[0]?.replies.map(reply => reply.id)).toEqual([
      '00000000-0000-4000-8000-000000000004',
    ])

    expect(repository.listReplies).toHaveBeenCalledWith('entry-1', [third.id, second.id])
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
    )
  })

  it('skips replies when there are no visible roots', async () => {
    const repository = createRepository()

    await expect(createService(repository).list('entry-1', { limit: 2 }))
      .resolves.toEqual({ items: [], nextCursor: null })

    expect(repository.listReplies).not.toHaveBeenCalled()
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
