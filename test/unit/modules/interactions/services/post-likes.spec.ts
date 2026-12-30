import type { PostLikesRepositoryPort } from '@/modules/interactions/post-likes/interface'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { PostLikesService } from '@/modules/interactions/services/post-likes'

function createRepository(
  overrides: Partial<PostLikesRepositoryPort> = {},
): PostLikesRepositoryPort {
  return {
    addLike: vi.fn().mockResolvedValue(undefined),
    countLikes: vi.fn().mockResolvedValue(0),
    hasLike: vi.fn().mockResolvedValue(false),
    isPublishedPost: vi.fn().mockResolvedValue(true),
    removeLike: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('likes service', () => {
  it('likes a post idempotently and returns the latest count', async () => {
    const repository = createRepository()

    vi.mocked(repository.countLikes).mockResolvedValue(4)

    const service = new PostLikesService(repository)

    await expect(service.like('user-1', 'entry-1')).resolves.toEqual({
      likeCount: 4,
      liked: true,
    })

    expect(repository.isPublishedPost).toHaveBeenCalledWith('entry-1')
    expect(repository.addLike).toHaveBeenCalledWith('entry-1', 'user-1')
  })

  it('removes a like and returns the latest count', async () => {
    const repository = createRepository()

    vi.mocked(repository.countLikes).mockResolvedValue(3)

    const service = new PostLikesService(repository)

    await expect(service.unlike('user-1', 'entry-1')).resolves.toEqual({
      likeCount: 3,
      liked: false,
    })

    expect(repository.removeLike).toHaveBeenCalledWith('entry-1', 'user-1')
  })

  it('reports whether the current user liked the post', async () => {
    const repository = createRepository()

    vi.mocked(repository.hasLike).mockResolvedValue(true)
    vi.mocked(repository.countLikes).mockResolvedValue(7)

    const service = new PostLikesService(repository)

    await expect(service.state('user-1', 'entry-1')).resolves.toEqual({
      likeCount: 7,
      liked: true,
    })
  })

  it('rejects likes on unknown or unpublished posts', async () => {
    const repository = createRepository({
      isPublishedPost: vi.fn().mockResolvedValue(false),
    })

    const service = new PostLikesService(repository)

    await expect(service.like('user-1', 'missing')).rejects.toMatchObject({
      code: ApiErrorCode.NotFound,
      status: 404,
    })

    expect(repository.addLike).not.toHaveBeenCalled()
  })
})
