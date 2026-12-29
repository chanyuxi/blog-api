import type { CommentsRepositoryPort } from './types'
import type { UserProfilesPort } from '@/modules/user-profiles/profiles.service'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  Comment,
  CommentList,
  CommentListQuery,
  CreateCommentRequest,
  DeleteCommentResponse,
} from '@chanyuxi/blog-contracts/interactions'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http/error'
import { UserProfilesService } from '@/modules/user-profiles/profiles.service'

import { CommentsRepository } from './comments.repository'
import { toComment, toThreads } from './mapper'
import { decodeCursor, encodeCursor } from './pagination'

const MODERATOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

const commentNotFoundMessage = 'Comment not found'
const forbiddenMessage = 'You do not have permission to delete this comment'
const parentNotFoundMessage = 'The comment being replied to was not found'
const postNotFoundMessage = 'Post not found'

@Injectable()
export class CommentsService {
  constructor(
    @Inject(CommentsRepository)
    private readonly repository: CommentsRepositoryPort,
    @Inject(UserProfilesService)
    private readonly profiles: UserProfilesPort,
  ) {}

  async create(
    userId: string,
    slug: string,
    request: CreateCommentRequest,
    authorName?: string,
  ): Promise<Comment> {
    const entryId = await this.requireEntry(slug)
    const parentId = request.parentId ?? null

    if (parentId !== null) {
      const parent = await this.repository.findActiveRootComment(
        entryId,
        parentId,
      )

      if (!parent) {
        throw HttpError.invalidRequest(parentNotFoundMessage, [
          { code: ApiErrorCode.NotFound, path: 'parentId' },
        ])
      }
    }

    await this.profiles.ensureAuthor(userId, authorName)

    const id = await this.repository.createComment({
      authorId: userId,
      body: request.body,
      entryId,
      parentId,
    })
    const comment = await this.repository.getCommentById(id)

    if (!comment) {
      throw new Error('Created comment was not found')
    }

    return toComment(comment)
  }

  async delete(
    userId: string,
    slug: string,
    commentId: string,
  ): Promise<DeleteCommentResponse> {
    const entryId = await this.requireEntry(slug)
    const comment = await this.repository.getCommentById(commentId)

    if (!comment || comment.entryId !== entryId) {
      throw HttpError.notFound(commentNotFoundMessage)
    }

    if (comment.authorId !== userId) {
      const role = await this.profiles.getRole(userId)

      if (role === undefined || !MODERATOR_ROLES.has(role)) {
        throw HttpError.forbidden(forbiddenMessage)
      }
    }

    if (comment.deletedAt === null) {
      await this.repository.softDeleteComment(entryId, commentId)
    }

    return { id: commentId }
  }

  async list(slug: string, query: CommentListQuery): Promise<CommentList> {
    const after
      = query.cursor === undefined ? undefined : decodeCursor(query.cursor)
    const entryId = await this.requireEntry(slug)
    const rows = await this.repository.listTopLevelComments(
      entryId,
      query.limit + 1,
      after,
    )
    const hasMore = rows.length > query.limit
    const roots = hasMore ? rows.slice(0, query.limit) : rows
    const last = roots.at(-1)
    const nextCursor
      = hasMore && last !== undefined ? encodeCursor(last) : null
    const replies
      = roots.length === 0
        ? []
        : await this.repository.listReplies(
            entryId,
            roots.map(root => root.id),
          )

    return { items: toThreads(roots, replies), nextCursor }
  }

  private async requireEntry(slug: string) {
    const entryId = await this.repository.findPublishedEntryIdBySlug(slug)

    if (entryId === undefined) {
      throw HttpError.notFound(postNotFoundMessage)
    }

    return entryId
  }
}
