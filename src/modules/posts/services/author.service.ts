import type { AuthorPostsRepositoryPort, PostCreateInput } from '../types'
import type { UserProfilesPort } from '@/modules/user-profiles/profiles.service'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  CreatePostRequest,
  PostList,
  UpdatePostRequest,
} from '@chanyuxi/blog-contracts/posts'

import { Inject, Injectable } from '@nestjs/common'

import { UserProfilesService } from '@/modules/user-profiles/profiles.service'

import { normalizeDescription, normalizeTags } from '../editor/normalization'
import { buildPatch } from '../editor/patch'
import { isSlugConflict, randomizeSlug, resolveSlug } from '../editor/slug'
import { MAX_POSTS_PER_USER } from '../limits'
import {
  summaryFromPost,
  toEditor,
  toPostList,
  toSummary,
  toUpdatedEditor,
} from '../mapper'
import { parseAuthorCursor } from '../pagination'
import { compilePost } from '../render'
import { PostsRepository } from '../repository/posts.repository'

import {
  postForbidden,
  postLimitReached,
  postNotFound,
  slugTaken,
  versionConflict,
} from './errors'

const EDITOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

@Injectable()
export class AuthorPostsService {
  constructor(
    @Inject(PostsRepository)
    private readonly repository: AuthorPostsRepositoryPort,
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
    const slug = await resolveSlug(this.repository, request.slug ?? request.title)
    const created = await this.createWithRetry({
      authorId: userId,
      contentMd,
      description: normalizeDescription(request.description),
      kind: 'post',
      render: await compilePost(contentMd),
      slug,
      tags: normalizeTags(request.tags),
      title: request.title,
    })

    if (!created) {
      throw postLimitReached()
    }

    const post = await this.repository.getById(created.id)

    if (!post) {
      throw postNotFound()
    }

    return toEditor(post)
  }

  async delete(userId: string, id: string) {
    await this.getEditablePost(userId, id)
    await this.repository.delete(id)
  }

  async getEditor(userId: string, id: string) {
    return toEditor(await this.getEditablePost(userId, id))
  }

  async listMine(
    userId: string,
    limit: number,
    cursor?: string,
  ): Promise<PostList> {
    const after = cursor === undefined ? undefined : parseAuthorCursor(cursor)
    const result = await this.repository.listByAuthor(userId, limit, after)

    return toPostList(result)
  }

  async publish(userId: string, id: string, version: number) {
    const post = await this.getEditablePost(userId, id)

    // Retrying an already-completed publish stays idempotent even when the
    // client only has the version it sent with the first attempt.
    if (post.status === 'published') {
      return toSummary(post)
    }

    if (post.version !== version) {
      throw versionConflict()
    }

    const published = await this.repository.publish(
      id,
      version,
      post.publishedAt ?? new Date(),
      userId,
    )

    if (!published) {
      throw versionConflict()
    }

    return toSummary(summaryFromPost(published, post))
  }

  async update(userId: string, id: string, request: UpdatePostRequest) {
    const post = await this.getEditablePost(userId, id)

    if (post.version !== request.version) {
      throw versionConflict()
    }

    const patch = await buildPatch(post, request, this.repository)

    if (Object.keys(patch).length === 0) {
      return toEditor(post)
    }

    const updated = await this.repository
      .update(id, request.version, patch, userId)
      .catch(rethrowSlugConflict)

    if (!updated) {
      throw versionConflict()
    }

    return toUpdatedEditor(post, updated, patch)
  }

  private async createWithRetry(input: PostCreateInput) {
    try {
      return await this.repository.create(input, MAX_POSTS_PER_USER)
    }
    catch (error) {
      if (!isSlugConflict(error)) {
        throw error
      }

      return this.repository
        .create({ ...input, slug: randomizeSlug(input.slug) }, MAX_POSTS_PER_USER)
        .catch(rethrowSlugConflict)
    }
  }

  private async getEditablePost(userId: string, id: string) {
    const post = await this.repository.getById(id)

    if (!post) {
      throw postNotFound()
    }

    // Fast path: the author needs no role lookup.
    if (post.author.id !== userId) {
      const role = await this.profiles.getRole(userId)

      if (role === undefined || !EDITOR_ROLES.has(role)) {
        throw postForbidden()
      }
    }

    return post
  }
}

// A concurrent save can claim the slug after our availability check.
function rethrowSlugConflict(error: unknown): never {
  if (isSlugConflict(error)) {
    throw slugTaken()
  }

  throw error
}
