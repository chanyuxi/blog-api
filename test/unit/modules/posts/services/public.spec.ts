import type { PublicPostsRepositoryPort } from '@/modules/posts/interface'

import { createHash } from 'node:crypto'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { MARKDOWN_COMPILER_VERSION } from '@/modules/posts/rendering/compile'
import { PublicPostsService } from '@/modules/posts/services/public'

import { createdAt, makeDetail, makeSummary, updatedAt } from '../fixtures'

function createRepository(): PublicPostsRepositoryPort {
  return {
    getDetailById: vi.fn(),
    listPublished: vi.fn().mockResolvedValue([]),
    updateCompiled: vi.fn().mockResolvedValue(undefined),
  }
}

describe('public posts service', () => {
  it('recompiles stale public content once', async () => {
    const repository = createRepository()

    vi.mocked(repository.getDetailById).mockResolvedValue(
      makeDetail({
        compilerVersion: MARKDOWN_COMPILER_VERSION - 1,
        contentMd: '**hello**',
        status: 'published',
        version: 3,
      }),
    )

    const service = new PublicPostsService(repository)

    const result = await service.getPublicDetail('post-1')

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

    vi.mocked(repository.getDetailById).mockResolvedValue(makeDetail())

    const service = new PublicPostsService(repository)

    await expect(service.getPublicDetail('post-1')).rejects.toMatchObject({
      code: ApiErrorCode.NotFound,
      status: 404,
    })
  })

  it('passes a parsed published cursor and search to the repository', async () => {
    const repository = createRepository()
    const summary = makeSummary({ publishedAt: updatedAt })
    const other = makeSummary({ id: '00000000-0000-4000-8000-000000000002' })
    const cursor = `${updatedAt.toISOString()}_${updatedAt.toISOString()}_${other.id}`

    vi.mocked(repository.listPublished).mockResolvedValue([summary, other])

    const service = new PublicPostsService(repository)
    const result = await service.listPublished({ cursor, limit: 1, search: 'hello' })

    expect(repository.listPublished).toHaveBeenCalledWith(
      2,
      { createdAt: updatedAt, id: other.id, publishedAt: updatedAt },
      { search: 'hello' },
    )

    expect(result.items.map(item => item.id)).toEqual([summary.id])
    expect(result.nextCursor).toBe(
      `${updatedAt.toISOString()}_${createdAt.toISOString()}_${summary.id}`,
    )
  })

  it('rejects malformed post cursors before querying', async () => {
    const repository = createRepository()
    const service = new PublicPostsService(repository)

    await expect(
      service.listPublished({ cursor: 'not-a-cursor', limit: 20, search: '' }),
    ).rejects.toMatchObject({
      code: ApiErrorCode.InvalidRequest,
      status: 400,
    })

    expect(repository.listPublished).not.toHaveBeenCalled()
  })

  it('returns a 404 for an unknown ID', async () => {
    const repository = createRepository()

    await expect(
      new PublicPostsService(repository).getPublicDetail('missing'),
    ).rejects.toMatchObject({ code: ApiErrorCode.NotFound, status: 404 })

    expect(repository.updateCompiled).not.toHaveBeenCalled()
  })

  it('uses a matching render without a cache write', async () => {
    const repository = createRepository()
    const contentMd = 'Cached'
    const sourceHash = createHash('sha256').update(contentMd).digest('hex')

    vi.mocked(repository.getDetailById).mockResolvedValue(
      makeDetail({ contentMd, sourceHash, status: 'published' }),
    )

    const result = await new PublicPostsService(repository).getPublicDetail('post-1')

    expect(repository.getDetailById).toHaveBeenCalledWith('post-1')
    expect(result.content).toEqual([])
    expect(result).not.toHaveProperty('contentMd')
    expect(repository.updateCompiled).not.toHaveBeenCalled()
  })
})
