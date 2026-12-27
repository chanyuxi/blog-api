import type { Post } from '@/db/schema'
import type {
  PostCreateInput,
  PostDetailRecord,
  PostsRepositoryPort,
  PostSummaryRecord,
} from '@/modules/posts/posts.repository'
import type { UserProfilesPort } from '@/modules/user-profiles/user-profiles.service'

import { PostErrorCode } from '@chanyuxi/blog-contracts/posts'
import { describe, expect, it, vi } from 'vitest'

import { HttpError } from '@/core/http'
import { PostsService } from '@/modules/posts/posts.service'
import { MARKDOWN_COMPILER_VERSION } from '@/shared/markdown/compile'

const author = { avatarUrl: null, displayName: 'Author', id: 'user-1' }
const createdAt = new Date('2026-01-01T00:00:00.000Z')
const updatedAt = new Date('2026-01-02T00:00:00.000Z')

function createProfiles(): UserProfilesPort {
  return {
    ensureAuthor: vi.fn().mockResolvedValue(undefined),
    getRole: vi.fn(),
  }
}

function createRepository(
  overrides: Partial<PostsRepositoryPort> = {},
): PostsRepositoryPort {
  return {
    create: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
    findExistingSlugs: vi.fn().mockResolvedValue([]),
    getById: vi.fn(),
    getBySlug: vi.fn(),
    listByAuthor: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    listPublished: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    publish: vi.fn(),
    update: vi.fn(),
    updateCompiled: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function createService(
  repository: PostsRepositoryPort,
  profiles: UserProfilesPort = createProfiles(),
) {
  return new PostsService(repository, profiles)
}

function makeDetail(
  overrides: Partial<PostDetailRecord> = {},
): PostDetailRecord {
  return {
    author,
    commentCount: 0,
    compilerVersion: MARKDOWN_COMPILER_VERSION,
    contentJson: [],
    contentMd: '',
    createdAt,
    description: null,
    id: 'post-1',
    likeCount: 0,
    publishedAt: null,
    slug: 'hello',
    sourceHash: null,
    status: 'draft',
    tags: [],
    title: 'Hello',
    updatedAt,
    version: 1,
    ...overrides,
  }
}

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    authorId: 'user-1',
    contentMd: '',
    createdAt,
    deletedAt: null,
    description: null,
    id: 'post-1',
    kind: 'post',
    lastEditedBy: null,
    publishedAt: null,
    slug: 'hello',
    status: 'draft',
    title: 'Hello',
    updatedAt,
    version: 1,
    ...overrides,
  }
}

function makeSummary(
  overrides: Partial<PostSummaryRecord> = {},
): PostSummaryRecord {
  return {
    author,
    commentCount: 0,
    createdAt,
    description: null,
    id: '00000000-0000-4000-8000-000000000001',
    likeCount: 0,
    publishedAt: createdAt,
    slug: 'hello',
    status: 'published',
    tags: [],
    title: 'Hello',
    updatedAt,
    ...overrides,
  }
}

function uniqueViolation() {
  return Object.assign(new Error('duplicate key'), {
    code: '23505',
    constraint: 'entries_slug_unique',
  })
}

describe('post service', () => {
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

  it('rejects creation once the author quota is reached', async () => {
    const repository = createRepository()

    vi.mocked(repository.create).mockResolvedValue(undefined)

    const service = createService(repository)

    const error = await service
      .create('user-1', { title: 'Hello' })
      .catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({ code: PostErrorCode.Limit, status: 403 })
  })

  it('rejects stale updates without writing', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail({ version: 2 }))

    const service = createService(repository)

    await expect(
      service.update('user-1', 'post-1', { title: 'New', version: 1 }),
    ).rejects.toMatchObject({ code: PostErrorCode.Conflict, status: 409 })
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

  it('maps a concurrent slug collision to a conflict', async () => {
    const repository = createRepository()

    vi.mocked(repository.getById).mockResolvedValue(makeDetail())
    vi.mocked(repository.update).mockRejectedValue(uniqueViolation())

    const service = createService(repository)

    await expect(
      service.update('user-1', 'post-1', { slug: 'other', version: 1 }),
    ).rejects.toMatchObject({ code: PostErrorCode.Conflict, status: 409 })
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
    ).rejects.toMatchObject({ code: PostErrorCode.Forbidden, status: 403 })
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

    const service = createService(repository)

    const result = await service.getPublic('hello')

    const call = vi.mocked(repository.updateCompiled).mock.calls[0]

    expect(call?.[0]).toBe('post-1')
    expect(call?.[1].compilerVersion).toBe(MARKDOWN_COMPILER_VERSION)
    expect(call?.[1].contentJson.length).toBeGreaterThan(0)
    expect(call?.[1].sourceHash).toMatch(/^[0-9a-f]{64}$/)
    expect(call?.[2]).toBe(3)
    expect(result.content).not.toEqual([])
  })

  it('hides drafts and unknown slugs from public reads', async () => {
    const repository = createRepository()

    vi.mocked(repository.getBySlug).mockResolvedValue(makeDetail())

    const service = createService(repository)

    await expect(service.getPublic('hello')).rejects.toMatchObject({
      code: PostErrorCode.NotFound,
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

    const service = createService(repository)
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
    const service = createService(repository)

    await expect(
      service.listPublished(20, 'not-a-cursor', ''),
    ).rejects.toMatchObject({
      code: PostErrorCode.InvalidRequest,
      status: 400,
    })
    await expect(
      service.listMine('user-1', 20, 'not-a-cursor'),
    ).rejects.toMatchObject({
      code: PostErrorCode.InvalidRequest,
      status: 400,
    })
    expect(repository.listPublished).not.toHaveBeenCalled()
    expect(repository.listByAuthor).not.toHaveBeenCalled()
  })

  it('passes a parsed author cursor to the repository', async () => {
    const repository = createRepository()
    const summary = makeSummary()

    vi.mocked(repository.listByAuthor).mockResolvedValue({
      items: [summary],
      nextCursor: null,
    })

    const service = createService(repository)
    const result = await service.listMine(
      'user-1',
      5,
      `${updatedAt.toISOString()}_${summary.id}`,
    )

    expect(repository.listByAuthor).toHaveBeenCalledWith('user-1', 5, {
      id: summary.id,
      updatedAt,
    })
    expect(result.items[0]?.id).toBe(summary.id)
    expect(result.nextCursor).toBeNull()
  })
})
