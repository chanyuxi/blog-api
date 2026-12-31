import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it, vi } from 'vitest'

import { MARKDOWN_COMPILER_VERSION } from '@/modules/posts/rendering/compile'

import {
  author,
  createdAt,
  makeDetail,
  makePost,
  makeSummary,
  updatedAt,
} from '../fixtures'

import {
  createProfiles,
  createRepository,
  createService,
} from './author-fixtures'

describe('author posts service', () => {
  it('compiles and replaces the render cache when content changes', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())
    vi.mocked(repository.update).mockResolvedValue(
      makePost({ contentMd: '**new**', version: 2 }),
    )

    const service = createService(repository)

    await service.update('user-1', 'post-1', {
      contentMd: '**new**',
      version: 1,
    })

    const call = vi.mocked(repository.update).mock.calls[0]

    expect(call?.[0]).toBe('post-1')
    expect(call?.[1]).toBe(1)
    expect(call?.[2].contentMd).toBe('**new**')
    expect(call?.[2].render?.compilerVersion).toBe(MARKDOWN_COMPILER_VERSION)
    expect(call?.[2].render?.contentJson.length).toBeGreaterThan(0)
    expect(call?.[2].render?.sourceHash).toMatch(/^[0-9a-f]{64}$/)
    expect(call?.[3]).toBe('user-1')
  })

  it('rejects stale updates without writing', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail({ version: 2 }))

    const service = createService(repository)

    await expect(
      service.update('user-1', 'post-1', { title: 'New', version: 1 }),
    ).rejects.toMatchObject({ code: ApiErrorCode.VersionConflict, status: 409 })

    expect(repository.update).not.toHaveBeenCalled()
  })

  it('updates only changed fields and advances the version', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())
    vi.mocked(repository.update).mockResolvedValue(
      makePost({ title: 'New', version: 2 }),
    )

    const service = createService(repository)

    const result = await service.update('user-1', 'post-1', {
      title: 'New',
      version: 1,
    })

    expect(repository.update).toHaveBeenCalledWith(
      'post-1',
      1,
      {
        title: 'New',
      },
      'user-1',
    )

    expect(result.version).toBe(2)
    expect(result.id).toBe('post-1')
    expect(result.title).toBe('New')
  })

  it('returns the current editor without writing when nothing changed', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())

    const service = createService(repository)

    const result = await service.update('user-1', 'post-1', {
      description: null,
      title: 'Hello',
      version: 1,
    })

    expect(repository.update).not.toHaveBeenCalled()
    expect(result.version).toBe(1)
  })

  it('prevents non-admin users from editing someone else post', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.getById).mockResolvedValue(
      makeDetail({ author: { ...author, id: 'user-2' } }),
    )

    vi.mocked(profiles.getRole).mockResolvedValue('user')

    const service = createService(repository, profiles)

    await expect(
      service.update('user-1', 'post-1', { title: 'New', version: 1 }),
    ).rejects.toMatchObject({ code: ApiErrorCode.Forbidden, status: 403 })
  })

  it('lets administrators edit another author post', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.getById).mockResolvedValue(
      makeDetail({ author: { ...author, id: 'user-2' } }),
    )

    vi.mocked(profiles.getRole).mockResolvedValue('admin')
    vi.mocked(repository.update).mockResolvedValue(makePost({ version: 2 }))

    const service = createService(repository, profiles)

    await expect(
      service.update('user-1', 'post-1', { title: 'Hi', version: 1 }),
    ).resolves.toMatchObject({ version: 2 })
  })

  it('keeps retrying publish idempotent with a stale version', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(
      makeDetail({ publishedAt: createdAt, status: 'published', version: 2 }),
    )

    const service = createService(repository)

    const result = await service.publish('user-1', 'post-1', 1)

    expect(result.status).toBe('published')
    expect(repository.publish).not.toHaveBeenCalled()
  })

  it('rejects a stale draft version before publishing', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail({ version: 2 }))

    await expect(
      createService(repository).publish('user-1', 'post-1', 1),
    ).rejects.toMatchObject({ code: ApiErrorCode.VersionConflict, status: 409 })

    expect(repository.publish).not.toHaveBeenCalled()
  })

  it('publishes a draft with the expected version', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())
    vi.mocked(repository.publish).mockResolvedValue(
      makePost({
        publishedAt: createdAt,
        status: 'published',
        version: 2,
      }),
    )

    const service = createService(repository)

    const result = await service.publish('user-1', 'post-1', 1)

    expect(repository.publish).toHaveBeenCalledWith(
      'post-1',
      1,
      expect.any(Date),
      'user-1',
    )

    expect(result.status).toBe('published')
  })

  it('returns a conflict when another edit wins the version check', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())
    vi.mocked(repository.update).mockResolvedValue(undefined)

    const service = createService(repository)

    await expect(
      service.update('user-1', 'post-1', { title: 'New', version: 1 }),
    ).rejects.toMatchObject({ code: ApiErrorCode.VersionConflict, status: 409 })
  })

  it('keeps the saved author, counts and new hashtags in the editor', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(
      makeDetail({ commentCount: 4, hashtags: ['Old'], likeCount: 8 }),
    )

    vi.mocked(repository.update).mockResolvedValue({ ...makePost({ version: 2 }), hashtags: ['New'] })

    const result = await createService(repository).update('user-1', 'post-1', {
      hashtags: ['New', 'new'],
      version: 1,
    })

    expect(result).toMatchObject({
      author,
      commentCount: 4,
      hashtags: ['New'],
      likeCount: 8,
      version: 2,
    })

    expect(repository.getById).toHaveBeenCalledTimes(1)
  })

  it('denies deletion to a non-author without an editor role', async () => {
    const repository = createRepository()
    const profiles = createProfiles()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())
    vi.mocked(profiles.getRole).mockResolvedValue('user')

    await expect(
      createService(repository, profiles).delete('user-2', 'post-1'),
    ).rejects.toMatchObject({ code: ApiErrorCode.Forbidden, status: 403 })

    expect(repository.delete).not.toHaveBeenCalled()
  })

  it('rejects malformed author cursors before querying', async () => {
    const repository = createRepository()
    const service = createService(repository)

    await expect(
      service.listMine('user-1', 20, 'not-a-cursor'),
    ).rejects.toMatchObject({
      code: ApiErrorCode.InvalidRequest,
      status: 400,
    })

    expect(repository.listByAuthor).not.toHaveBeenCalled()
  })

  it('passes a parsed author cursor to the repository', async () => {
    const repository = createRepository()
    const summary = makeSummary()

    vi.mocked(repository.listByAuthor).mockResolvedValue([summary])

    const service = createService(repository)
    const result = await service.listMine(
      'user-1',
      5,
      `${updatedAt.toISOString()}_${summary.id}`,
    )

    expect(repository.listByAuthor).toHaveBeenCalledWith('user-1', 6, {
      id: summary.id,
      updatedAt,
    })

    expect(result.items[0]?.id).toBe(summary.id)
    expect(result.nextCursor).toBeNull()
  })

  it('pages drafts by last edit and keeps the author cursor format', async () => {
    const repository = createRepository()
    const draft = makeSummary({ publishedAt: null, status: 'draft' })
    const older = makeSummary({ id: '00000000-0000-4000-8000-000000000002', updatedAt: createdAt })

    vi.mocked(repository.listByAuthor).mockResolvedValue([draft, older])

    const result = await createService(repository).listMine('user-1', 1)

    expect(repository.listByAuthor).toHaveBeenCalledWith('user-1', 2, undefined)
    expect(result.items.map(item => item.id)).toEqual([draft.id])
    expect(result.nextCursor).toBe(`${updatedAt.toISOString()}_${draft.id}`)
  })
})
