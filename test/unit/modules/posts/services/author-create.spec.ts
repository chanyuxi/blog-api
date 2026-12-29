import type { PostCreateInput } from '@/modules/posts/types'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { HttpError } from '@/core/http/error'

import {
  createProfiles,
  createRepository,
  createService,
  uniqueViolation,
} from './author.fixtures'
import { makeDetail, makePost } from './fixtures'

describe('author post creation', () => {
  it('creates a post with a generated slug and compiled content', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.create).mockImplementation(async input =>
      makePost({ slug: input.slug, title: input.title }),
    )
    vi.mocked(repository.getById).mockResolvedValue(makeDetail())

    const service = createService(repository, profiles)

    const result = await service.create(
      'user-1',
      { contentMd: '# Title', title: 'Hello world' },
      'Author',
    )

    expect(profiles.ensureAuthor).toHaveBeenCalledWith('user-1', 'Author')
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        authorId: 'user-1',
        contentMd: '# Title',
        slug: 'hello-world',
        title: 'Hello world',
      }),
      expect.any(Number),
    )
    expect(result.slug).toBe('hello')
  })

  it('deduplicates tags case-insensitively while preserving order', async () => {
    const repository = createRepository()

    vi.mocked(repository.create).mockResolvedValue(makePost())
    vi.mocked(repository.getById).mockResolvedValue(makeDetail())

    const service = createService(repository)

    await service.create('user-1', {
      tags: ['React', 'react', ' TypeScript ', ''],
      title: 'Hello',
    })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tags: ['React', 'TypeScript'],
      }),
      expect.any(Number),
    )
  })

  it('skips existing slugs and reserved slugs', async () => {
    const repository = createRepository()

    vi.mocked(repository.findExistingSlugs).mockResolvedValue(['hello'])
    vi.mocked(repository.create).mockResolvedValue(
      makePost({ slug: 'hello-2' }),
    )
    vi.mocked(repository.getById).mockResolvedValue(
      makeDetail({ slug: 'hello-2' }),
    )

    const service = createService(repository)

    await service.create('user-1', { slug: 'hello', title: 'Hello' })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'hello-2' }),
      expect.any(Number),
    )
  })

  it('suffixes reserved slugs instead of rejecting them', async () => {
    const repository = createRepository()

    vi.mocked(repository.create).mockResolvedValue(makePost())
    vi.mocked(repository.getById).mockResolvedValue(makeDetail())

    const service = createService(repository)

    await service.create('user-1', { slug: 'editor', title: 'Editor' })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'editor-post' }),
      expect.any(Number),
    )
  })

  it('retries once with a random suffix on a slug race', async () => {
    const repository = createRepository()

    vi.mocked(repository.create)
      .mockRejectedValueOnce(uniqueViolation())
      .mockImplementation(async (input: PostCreateInput) =>
        makePost({ slug: input.slug }),
      )
    vi.mocked(repository.getById).mockResolvedValue(makeDetail())

    const service = createService(repository)

    await service.create('user-1', { slug: 'hello', title: 'Hello' })

    expect(repository.create).toHaveBeenCalledTimes(2)
    expect(vi.mocked(repository.create).mock.calls[1]?.[0].slug).toMatch(
      /^hello-[0-9a-f]{8}$/,
    )
  })

  it('reports a slug conflict when the retry also collides', async () => {
    const repository = createRepository()

    vi.mocked(repository.create).mockRejectedValue(uniqueViolation())

    await expect(
      createService(repository).create('user-1', { slug: 'hello', title: 'Hello' }),
    ).rejects.toMatchObject({
      code: ApiErrorCode.Conflict,
      fields: [{ code: ApiErrorCode.Conflict, path: 'slug' }],
      status: 409,
    })
    expect(repository.create).toHaveBeenCalledTimes(2)
  })

  it('rejects creation once the author quota is reached', async () => {
    const repository = createRepository()

    vi.mocked(repository.create).mockResolvedValue(undefined)

    const service = createService(repository)

    const error = await service
      .create('user-1', { title: 'Hello' })
      .catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({ code: ApiErrorCode.LimitExceeded, status: 403 })
  })

  it('propagates unrelated unique constraints without retrying', async () => {
    const repository = createRepository()
    const failure = Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint: 'other_unique',
    })

    vi.mocked(repository.create).mockRejectedValue(failure)

    const service = createService(repository)

    await expect(service.create('user-1', { title: 'Hello' }))
      .rejects.toBe(failure)
    expect(repository.create).toHaveBeenCalledTimes(1)
  })
})
