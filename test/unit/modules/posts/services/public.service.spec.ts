import type { PublicPostsRepositoryPort } from '@/modules/posts/types'

import { createHash } from 'node:crypto'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { PublicPostsService } from '@/modules/posts/services/public.service'
import { MARKDOWN_COMPILER_VERSION } from '@/shared/markdown/compile'

import { createdAt, makeDetail, makeSummary, updatedAt } from './fixtures'

function createRepository(): PublicPostsRepositoryPort {
  return {
    getBySlug: vi.fn(),
    listPublished: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    updateCompiled: vi.fn().mockResolvedValue(undefined),
  }
}

describe('public posts service', () => {
  it('recompiles stale public content once', async () => {
    const repository = createRepository()

    vi.mocked(repository.getBySlug).mockResolvedValue(
      makeDetail({
        compilerVersion: MARKDOWN_COMPILER_VERSION - 1,
        contentMd: '**hello**',
        status: 'published',
        version: 3,
      }),
    )

    const service = new PublicPostsService(repository)

    const result = await service.getPublic('hello')

    const call = vi.mocked(repository.updateCompiled).mock.calls[0]

    expect(call?.[0]).toBe('post-1')
    expect(call?.[1].compilerVersion).toBe(MARKDOWN_COMPILER_VERSION)
    expect(call?.[1].contentJson.length).toBeGreaterThan(0)
    expect(call?.[1].sourceHash).toMatch(/^[0-9a-f]{64}$/)
    expect(call?.[2]).toBe(3)
    expect(result.content).not.toEqual([])
  })

  it('hides drafts from public reads', async () => {
    const repository = createRepository()

    vi.mocked(repository.getBySlug).mockResolvedValue(makeDetail())

    const service = new PublicPostsService(repository)

    await expect(service.getPublic('hello')).rejects.toMatchObject({
      code: ApiErrorCode.NotFound,
      status: 404,
    })
  })

  it('passes a parsed published cursor and search to the repository', async () => {
    const repository = createRepository()
    const summary = makeSummary()
    const cursor = `${createdAt.toISOString()}_${updatedAt.toISOString()}_${summary.id}`

    vi.mocked(repository.listPublished).mockResolvedValue({
      items: [summary],
      nextCursor: 'next-page',
    })

    const service = new PublicPostsService(repository)
    const result = await service.listPublished(12, cursor, 'hello')

    expect(repository.listPublished).toHaveBeenCalledWith(
      12,
      { createdAt: updatedAt, id: summary.id, publishedAt: createdAt },
      'hello',
    )
    expect(result.items[0]?.id).toBe(summary.id)
    expect(result.nextCursor).toBe('next-page')
  })

  it('rejects malformed post cursors before querying', async () => {
    const repository = createRepository()
    const service = new PublicPostsService(repository)

    await expect(
      service.listPublished(20, 'not-a-cursor', ''),
    ).rejects.toMatchObject({
      code: ApiErrorCode.InvalidRequest,
      status: 400,
    })
    expect(repository.listPublished).not.toHaveBeenCalled()
  })

  it('returns a 404 for an unknown slug', async () => {
    const repository = createRepository()

    await expect(
      new PublicPostsService(repository).getPublic('missing'),
    ).rejects.toMatchObject({ code: ApiErrorCode.NotFound, status: 404 })
    expect(repository.updateCompiled).not.toHaveBeenCalled()
  })

  it('uses a matching render without a cache write', async () => {
    const repository = createRepository()
    const contentMd = 'Cached'
    const sourceHash = createHash('sha256').update(contentMd).digest('hex')

    vi.mocked(repository.getBySlug).mockResolvedValue(
      makeDetail({ contentMd, sourceHash, status: 'published' }),
    )

    const result = await new PublicPostsService(repository).getPublic('hello')

    expect(result.content).toEqual([])
    expect(result).not.toHaveProperty('contentMd')
    expect(repository.updateCompiled).not.toHaveBeenCalled()
  })
})
