import type {
  PostAuthorListCursor,
  PostAuthorRecord,
  PostCreateInput,
  PostEditorRecord,
  PostPublishedListCursor,
  PostsRepositoryPort,
  PostSummaryRecord,
  PostUpdatePatch,
} from './posts.repository'
import type { Post } from '@/db/schema'
import type { UserProfilesPort } from '@/modules/user-profiles/user-profiles.service'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  CreatePostRequest,
  PostEditor,
  PostList,
  PostSummary,
  UpdatePostRequest,
} from '@chanyuxi/blog-contracts/posts'

import { createHash, randomUUID } from 'node:crypto'

import {
  MAX_POST_TAGS,
  PostErrorCode,
  postIdSchema,
} from '@chanyuxi/blog-contracts/posts'
import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http'
import { UserProfilesService } from '@/modules/user-profiles/user-profiles.service'
import {
  MAX_POSTS_PER_USER,
  RESERVED_POST_SLUGS,
} from '@/shared/constants/posts'
import {
  compileMarkdown,
  MARKDOWN_COMPILER_VERSION,
} from '@/shared/markdown/compile'
import { suffixPostSlug, toPostSlug } from '@/shared/utils/post-slug'
import { dedupeTagNames } from '@/shared/utils/tags'

import { PostsRepository } from './posts.repository'

const EDITOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

const postNotFoundMessage = 'Post not found'
const postForbiddenMessage = 'You do not have permission to edit this post'
const postConflictMessage
  = 'This post changed elsewhere. Reload it and try again.'
const postLimitMessage = `You have reached the limit of ${MAX_POSTS_PER_USER} posts`
const postSlugTakenMessage = 'This slug is already taken. Choose another one.'

const SLUG_UNIQUE_CONSTRAINT = 'entries_slug_unique'
const MAX_SLUG_ATTEMPTS = 50

@Injectable()
export class PostsService {
  constructor(
    @Inject(PostsRepository) private readonly repository: PostsRepositoryPort,
    @Inject(UserProfilesService)
    private readonly profiles: UserProfilesPort,
  ) {}

  async create(
    userId: string,
    request: CreatePostRequest,
    authorName?: string,
  ) {
    await this.profiles.ensureAuthor(userId, authorName)

    const contentMd = request.contentMd ?? ''
    const slug = await this.resolveSlug(request.slug ?? request.title)
    const compiled = await this.compile(contentMd)

    const input: PostCreateInput = {
      authorId: userId,
      contentMd,
      description: normalizeDescription(request.description),
      kind: 'post',
      render: {
        compilerVersion: MARKDOWN_COMPILER_VERSION,
        contentJson: compiled,
        sourceHash: hashContent(contentMd),
      },
      slug,
      tags: normalizeTags(request.tags),
      title: request.title,
    }

    let created: Post | undefined

    try {
      created = await this.repository.create(input, MAX_POSTS_PER_USER)
    }
    catch (error) {
      if (!isUniqueViolation(error)) {
        throw error
      }

      created = await this.repository.create(
        { ...input, slug: suffixPostSlug(slug, randomUUID().slice(0, 8)) },
        MAX_POSTS_PER_USER,
      )
    }

    if (!created) {
      throw new HttpError(403, PostErrorCode.Limit, postLimitMessage)
    }

    const post = await this.repository.getById(created.id)

    if (!post) {
      throw notFound()
    }

    return this.toEditor(post)
  }

  async delete(userId: string, id: string) {
    await this.getEditablePost(userId, id)
    await this.repository.delete(id)
  }

  async getEditor(userId: string, id: string) {
    return this.toEditor(await this.getEditablePost(userId, id))
  }

  async getPublic(slug: string) {
    const post = await this.repository.getBySlug(slug)

    if (!post || post.status !== 'published') {
      throw notFound()
    }

    let content = post.contentJson
    const sourceHash = hashContent(post.contentMd)

    if (
      post.compilerVersion !== MARKDOWN_COMPILER_VERSION
      || post.sourceHash !== sourceHash
      || content === null
    ) {
      content = await this.compile(post.contentMd)

      await this.repository.updateCompiled(
        post.id,
        {
          compilerVersion: MARKDOWN_COMPILER_VERSION,
          contentJson: content,
          sourceHash,
        },
        post.version,
      )
    }

    return {
      ...toSummary(post),
      content,
    }
  }

  async listMine(
    userId: string,
    limit: number,
    cursor?: string,
  ): Promise<PostList> {
    const after = cursor === undefined ? undefined : parseAuthorCursor(cursor)
    const result = await this.repository.listByAuthor(userId, limit, after)

    return {
      items: result.items.map(toSummary),
      nextCursor: result.nextCursor,
    }
  }

  async listPublished(
    limit: number,
    cursor?: string,
    search: string = '',
  ): Promise<PostList> {
    const after
      = cursor === undefined ? undefined : parsePublishedCursor(cursor)
    const result = await this.repository.listPublished(limit, after, search)

    return {
      items: result.items.map(toSummary),
      nextCursor: result.nextCursor,
    }
  }

  async publish(userId: string, id: string, version: number) {
    const post = await this.getEditablePost(userId, id)

    // Retrying an already-completed publish stays idempotent even when the
    // client only has the version it sent with the first attempt.
    if (post.status === 'published') {
      return toSummary(post)
    }

    if (post.version !== version) {
      throw conflict()
    }

    const published = await this.repository.publish(
      id,
      version,
      post.publishedAt ?? new Date(),
      userId,
    )

    if (!published) {
      throw conflict()
    }

    return toSummary(
      summaryFromPost(published, post.author, post.tags, post),
    )
  }

  async update(userId: string, id: string, request: UpdatePostRequest) {
    const post = await this.getEditablePost(userId, id)

    if (post.version !== request.version) {
      throw conflict()
    }

    const patch: PostUpdatePatch = {}

    if (request.title !== undefined && request.title !== post.title) {
      patch.title = request.title
    }

    if (request.slug !== undefined && request.slug !== post.slug) {
      patch.slug = await this.resolveSlug(request.slug, id)
    }

    if (request.description !== undefined) {
      const description = normalizeDescription(request.description)

      if (description !== post.description) {
        patch.description = description
      }
    }

    if (request.tags !== undefined) {
      const tags = normalizeTags(request.tags)

      if (!areEqual(tags, post.tags)) {
        patch.tags = tags
      }
    }

    if (
      request.contentMd !== undefined
      && (request.contentMd !== post.contentMd
        || post.compilerVersion !== MARKDOWN_COMPILER_VERSION)
    ) {
      patch.contentMd = request.contentMd
      patch.render = {
        compilerVersion: MARKDOWN_COMPILER_VERSION,
        contentJson: await this.compile(request.contentMd),
        sourceHash: hashContent(request.contentMd),
      }
    }

    if (Object.keys(patch).length === 0) {
      return this.toEditor(post)
    }

    let updated: Post | undefined

    try {
      updated = await this.repository.update(
        id,
        request.version,
        patch,
        userId,
      )
    }
    catch (error) {
      // A concurrent save may steal the slug between our probe and the
      // write; surface it as a conflict instead of a database error.
      if (isUniqueViolation(error)) {
        throw new HttpError(409, PostErrorCode.Conflict, postSlugTakenMessage)
      }

      throw error
    }

    if (!updated) {
      throw conflict()
    }

    // The author row cannot change through an update, and the render cache is
    // either the freshly compiled patch or the record read before the write.
    return this.toEditor({
      ...summaryFromPost(
        updated,
        post.author,
        patch.tags ?? post.tags,
        post,
      ),
      compilerVersion:
        patch.render?.compilerVersion ?? post.compilerVersion,
      contentMd: updated.contentMd,
      version: updated.version,
    })
  }

  private async compile(contentMd: string) {
    return compileMarkdown(contentMd, {
      mode: 'post',
      sanitize: true,
    })
  }

  private async getEditablePost(userId: string, id: string) {
    const post = await this.repository.getById(id)

    if (!post) {
      throw notFound()
    }

    // Fast path: the author needs no role lookup.
    if (post.author.id !== userId) {
      const role = await this.profiles.getRole(userId)

      if (role === undefined || !EDITOR_ROLES.has(role)) {
        throw new HttpError(403, PostErrorCode.Forbidden, postForbiddenMessage)
      }
    }

    return post
  }

  private async resolveSlug(base: string, excludeId?: string) {
    const requested = toPostSlug(base)
    const root = RESERVED_POST_SLUGS.has(requested)
      ? `${requested}-post`
      : requested

    // Ask once which of the finite candidates already exist, then pick the
    // first free one; a prefix query could hide the exact matches behind
    // longer slugs.
    const candidates = [root]

    for (let attempt = 2; attempt <= MAX_SLUG_ATTEMPTS; attempt += 1) {
      candidates.push(suffixPostSlug(root, String(attempt)))
    }

    const taken = new Set(
      await this.repository.findExistingSlugs(candidates, excludeId),
    )
    const free = candidates.find(candidate => !taken.has(candidate))

    return free ?? suffixPostSlug(root, randomUUID().slice(0, 8))
  }

  private toEditor(post: PostEditorRecord): PostEditor {
    return {
      ...toSummary(post),
      compilerVersion: post.compilerVersion ?? 0,
      contentMd: post.contentMd,
      version: post.version,
    }
  }
}

function areEqual(left: string[], right: string[]) {
  return (
    left.length === right.length
    && left.every((value, index) => value === right[index])
  )
}

function conflict() {
  return new HttpError(409, PostErrorCode.Conflict, postConflictMessage)
}

function hashContent(contentMd: string) {
  return createHash('sha256').update(contentMd).digest('hex')
}

function invalidCursor() {
  return new HttpError(
    400,
    PostErrorCode.InvalidRequest,
    'The pagination cursor is invalid',
  )
}

function isUniqueViolation(error: unknown) {
  // Drizzle wraps driver failures in DrizzleQueryError, so the
  // PostgreSQL code lives somewhere on the cause chain.
  let current: unknown = error

  while (typeof current === 'object' && current !== null) {
    const candidate = current as {
      cause?: unknown
      code?: unknown
      constraint?: unknown
    }

    if (
      candidate.code === '23505'
      && candidate.constraint === SLUG_UNIQUE_CONSTRAINT
    ) {
      return true
    }

    current = candidate.cause
  }

  return false
}

function normalizeDescription(value: null | string | undefined) {
  const description = value?.trim() ?? ''

  return description || null
}

function normalizeTags(tags: string[] | undefined) {
  if (!tags) {
    return []
  }

  return dedupeTagNames(tags).slice(0, MAX_POST_TAGS)
}

function notFound() {
  return new HttpError(404, PostErrorCode.NotFound, postNotFoundMessage)
}

function parseAuthorCursor(cursor: string): PostAuthorListCursor {
  const parts = cursor.split('_')

  if (parts.length !== 2) {
    throw invalidCursor()
  }

  const updatedAt = parseCursorDate(parts[0])
  const id = parts[1]

  if (!updatedAt || id === undefined || !postIdSchema.safeParse(id).success) {
    throw invalidCursor()
  }

  return { id, updatedAt }
}

function parseCursorDate(value: string | undefined) {
  if (value === undefined) {
    return undefined
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime()) || date.toISOString() !== value
    ? undefined
    : date
}

function parsePublishedCursor(cursor: string): PostPublishedListCursor {
  const parts = cursor.split('_')

  if (parts.length !== 3) {
    throw invalidCursor()
  }

  const publishedAt = parseCursorDate(parts[0])
  const createdAt = parseCursorDate(parts[1])
  const id = parts[2]

  if (
    !publishedAt
    || !createdAt
    || id === undefined
    || !postIdSchema.safeParse(id).success
  ) {
    throw invalidCursor()
  }

  return { createdAt, id, publishedAt }
}

// Reuse the author from the initial read to avoid a second join.
function summaryFromPost(
  post: Post,
  author: PostAuthorRecord,
  tags: string[],
  counts: Pick<PostSummaryRecord, 'commentCount' | 'likeCount'>,
): PostSummaryRecord {
  return {
    author,
    commentCount: counts.commentCount,
    createdAt: post.createdAt,
    description: post.description,
    id: post.id,
    likeCount: counts.likeCount,
    publishedAt: post.publishedAt,
    slug: post.slug,
    status: post.status,
    tags,
    title: post.title,
    updatedAt: post.updatedAt,
  }
}

function toSummary(post: PostSummaryRecord): PostSummary {
  return {
    author: post.author,
    commentCount: post.commentCount,
    createdAt: post.createdAt.toISOString(),
    description: post.description,
    id: post.id,
    likeCount: post.likeCount,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    slug: post.slug,
    status: post.status,
    tags: post.tags,
    title: post.title,
    updatedAt: post.updatedAt.toISOString(),
  }
}
