import type { InteractionsRepositoryPort } from '@/modules/interactions/interactions.repository'

import { LikeErrorCode } from '@chanyuxi/blog-contracts/interactions'
import { describe, expect, it, vi } from 'vitest'

import { LikesService } from '@/modules/interactions/likes.service'

function createRepository(
  overrides: Partial<InteractionsRepositoryPort> = {},
): InteractionsRepositoryPort {
  return {
    addLike: vi.fn().mockResolvedValue(undefined),
    countLikes: vi.fn().mockResolvedValue(0),
    createComment: vi.fn(),
    findActiveRootComment: vi.fn(),
    findPublishedEntryIdBySlug: vi.fn().mockResolvedValue('entry-1'),
    getCommentById: vi.fn(),
    hasLike: vi.fn().mockResolvedValue(false),
    listReplies: vi.fn(),
    listTopLevelComments: vi.fn(),
    removeLike: vi.fn().mockResolvedValue(undefined),
    softDeleteComment: vi.fn(),
    ...overrides,
  }
}

describe('likes service', () => {
  it('likes a post idempotently and returns the latest count', async () => {
    const repository = createRepository()

    vi.mocked(repository.countLikes).mockResolvedValue(4)

    const service = new LikesService(repository)

    await expect(service.like('user-1', 'hello')).resolves.toEqual({
      likeCount: 4,
      liked: true,
    })
    expect(repository.addLike).toHaveBeenCalledWith('entry-1', 'user-1')
  })

  it('removes a like and returns the latest count', async () => {
    const repository = createRepository()

    vi.mocked(repository.countLikes).mockResolvedValue(3)

    const service = new LikesService(repository)

    await expect(service.unlike('user-1', 'hello')).resolves.toEqual({
      likeCount: 3,
      liked: false,
    })
    expect(repository.removeLike).toHaveBeenCalledWith('entry-1', 'user-1')
  })

  it('reports whether the current user liked the post', async () => {
    const repository = createRepository()

    vi.mocked(repository.hasLike).mockResolvedValue(true)
    vi.mocked(repository.countLikes).mockResolvedValue(7)

    const service = new LikesService(repository)

    await expect(service.state('user-1', 'hello')).resolves.toEqual({
      likeCount: 7,
      liked: true,
    })
  })

  it('rejects likes on unknown or unpublished posts', async () => {
    const repository = createRepository({
      findPublishedEntryIdBySlug: vi.fn().mockResolvedValue(undefined),
    })

    const service = new LikesService(repository)

    await expect(service.like('user-1', 'missing')).rejects.toMatchObject({
      code: LikeErrorCode.NotFound,
      status: 404,
    })
    expect(repository.addLike).not.toHaveBeenCalled()
  })
})
