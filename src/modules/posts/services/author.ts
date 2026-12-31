import type { AuthorPostsRepositoryPort } from '../interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  CreatePostRequest,
  PostList,
  UpdatePostRequest,
} from '@chanyuxi/blog-contracts/posts'

import { Inject, Injectable } from '@nestjs/common'

import { UserProfilesService } from '@/modules/user-profiles/services/profile'
import { paginate } from '@/shared/pagination/paginate'

import { normalizeDescription, normalizeHashtags } from '../author/normalization'
import { buildPatch } from '../author/patch'
import { toPostEditorRecord, toPostSummaryRecord } from '../author/records'
import { invalidCategory, postForbidden, postNotFound, versionConflict } from '../errors'
import { toPostEditor, toPostList, toPostSummary } from '../mapper'
import { authorCursor } from '../pagination'
import { compilePost } from '../rendering/render'
import { PostsRepository } from '../repository/repository'

const EDITOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

@Injectable()
export class AuthorPostsService {
  constructor(
    @Inject(PostsRepository)
    private readonly postsRepository: AuthorPostsRepositoryPort,
    @Inject(UserProfilesService)
    private readonly userProfilesService: UserProfilesPort,
  ) {}

  async create(userId: string, request: CreatePostRequest) {
    const contentMd = request.contentMd ?? ''

    const created = await this.postsRepository.create({
      authorId: userId,
      categoryId: request.categoryId ?? null,
      contentMd,
      description: normalizeDescription(request.description),
      hashtags: normalizeHashtags(request.hashtags),
      render: await compilePost(contentMd),
      title: request.title,
    })

    if (created === 'invalidCategory') {
      throw invalidCategory()
    }

    const post = await this.postsRepository.getById(created.id)

    if (!post) {
      throw postNotFound()
    }

    return toPostEditor(post)
  }

  async delete(userId: string, id: string) {
    await this.getEditablePost(userId, id)
    await this.postsRepository.delete(id)
  }

  async getEditor(userId: string, id: string) {
    return toPostEditor(await this.getEditablePost(userId, id))
  }

  async listMine(
    userId: string,
    limit: number,
    cursor?: string,
  ): Promise<PostList> {
    const result = await paginate({
      codec: authorCursor,
      cursor,
      fetch: (take, after) => this.postsRepository.listByAuthor(userId, take, after),
      limit,
    })

    return toPostList(result)
  }

  async publish(userId: string, id: string, version: number) {
    const post = await this.getEditablePost(userId, id)

    // Retrying an already-completed publish stays idempotent even when the
    // client only has the version it sent with the first attempt.
    if (post.status === 'published') {
      return toPostSummary(post)
    }

    if (post.version !== version) {
      throw versionConflict()
    }

    const published = await this.postsRepository.publish(
      id,
      version,
      post.publishedAt ?? new Date(),
      userId,
    )

    if (published === 'invalidCategory') {
      throw invalidCategory()
    }

    if (!published) {
      throw versionConflict()
    }

    return toPostSummary(toPostSummaryRecord(published, post))
  }

  async update(userId: string, id: string, request: UpdatePostRequest) {
    const post = await this.getEditablePost(userId, id)

    if (post.version !== request.version) {
      throw versionConflict()
    }

    if (post.status === 'published' && request.categoryId === null) {
      throw invalidCategory()
    }

    const patch = await buildPatch(post, request)

    if (Object.keys(patch).length === 0) {
      return toPostEditor(post)
    }

    const updated = await this.postsRepository.update(id, request.version, patch, userId)

    if (updated === 'invalidCategory') {
      throw invalidCategory()
    }

    if (!updated) {
      throw versionConflict()
    }

    return toPostEditor(toPostEditorRecord(updated, post, patch))
  }

  private async getEditablePost(userId: string, id: string) {
    const post = await this.postsRepository.getById(id)

    if (!post) {
      throw postNotFound()
    }

    // Fast path: the author needs no role lookup.
    if (post.author.id !== userId) {
      const role = await this.userProfilesService.getRole(userId)

      if (role === undefined || !EDITOR_ROLES.has(role)) {
        throw postForbidden()
      }
    }

    return post
  }
}
