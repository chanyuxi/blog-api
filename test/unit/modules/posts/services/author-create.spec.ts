import { describe, expect, it, vi } from 'vitest'

import { makeDetail, makePost } from '../fixtures'

import {
  createProfiles,
  createRepository,
  createService,
} from './author-fixtures'

describe('author post creation', () => {
  it('returns the new database ID and compiles the draft without a profile lookup', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    const draft = makePost({ contentMd: '# Title', title: 'Hello world' })

    vi.mocked(repository.create).mockResolvedValue(draft)
    vi.mocked(repository.getById).mockResolvedValue(makeDetail(draft))

    const service = createService(repository, profiles)

    const result = await service.create('user-1', {
      contentMd: draft.contentMd,
      title: draft.title,
    })

    expect(profiles.getRole).not.toHaveBeenCalled()
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        authorId: 'user-1',
        contentMd: '# Title',
        render: expect.objectContaining({ contentJson: expect.any(Array) }),
        title: 'Hello world',
      }),
    )

    expect(repository.getById).toHaveBeenCalledWith(draft.id)
    expect(result.id).toBe(draft.id)
  })

  it('deduplicates hashtags case-insensitively while preserving order', async () => {
    const repository = createRepository()

    vi.mocked(repository.create).mockResolvedValue(makePost())
    vi.mocked(repository.getById).mockResolvedValue(makeDetail())

    const service = createService(repository)

    await service.create('user-1', {
      hashtags: ['#React', 'react', ' TypeScript '],
      title: 'Hello',
    })

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        hashtags: ['React', 'TypeScript'],
      }),
    )
  })

  it('propagates database failures without retrying', async () => {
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
