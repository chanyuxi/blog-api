import type { CommentsRepositoryPort } from './interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'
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
import { UserProfilesService } from '@/modules/user-profiles/service'
import { paginate } from '@/shared/pagination/paginate'

import { toComment, toThreads } from './mapper'
import { commentCursor } from './pagination'
import { CommentsRepository } from './repository'

const MODERATOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

const commentNotFoundMessage = 'Comment not found'
const forbiddenMessage = 'You do not have permission to delete this comment'
const parentNotFoundMessage = 'The comment being replied to was not found'
const postNotFoundMessage = 'Post not found'

@Injectable()
export class CommentsService {
  constructor(
    @Inject(CommentsRepository)
    private readonly commentsRepository: CommentsRepositoryPort,
    @Inject(UserProfilesService)
    private readonly userProfilesService: UserProfilesPort,
  ) {}

  async create(
    userId: string,
    entryId: string,
    request: CreateCommentRequest,
  ): Promise<Comment> {
    await this.requirePublishedPost(entryId)
    const parentId = request.parentId ?? null

    if (parentId !== null) {
      const parent = await this.commentsRepository.findActiveRootComment(
        entryId,
        parentId,
      )

      if (!parent) {
        throw HttpError.invalidRequest(parentNotFoundMessage, [
          { code: ApiErrorCode.NotFound, path: 'parentId' },
        ])
      }
    }

    const id = await this.commentsRepository.createComment({
      authorId: userId,
      body: request.body,
      entryId,
      parentId,
    })
    const comment = await this.commentsRepository.getCommentById(id)

    if (!comment) {
      throw new Error('Created comment was not found')
    }

    return toComment(comment)
  }

  async delete(
    userId: string,
    entryId: string,
    commentId: string,
  ): Promise<DeleteCommentResponse> {
    await this.requirePublishedPost(entryId)
    const comment = await this.commentsRepository.getCommentById(commentId)

    if (!comment || comment.entryId !== entryId) {
      throw HttpError.notFound(commentNotFoundMessage)
    }

    if (comment.authorId !== userId) {
      const role = await this.userProfilesService.getRole(userId)

      if (role === undefined || !MODERATOR_ROLES.has(role)) {
        throw HttpError.forbidden(forbiddenMessage)
      }
    }

    if (comment.deletedAt === null) {
      await this.commentsRepository.softDeleteComment(entryId, commentId)
    }

    return { id: commentId }
  }

  async list(entryId: string, query: CommentListQuery): Promise<CommentList> {
    const { items: roots, nextCursor } = await paginate({
      ...query,
      codec: commentCursor,
      fetch: async (take, after) => {
        await this.requirePublishedPost(entryId)

        return this.commentsRepository.listTopLevelComments(entryId, take, after)
      },
    })
    const replies
      = roots.length === 0
        ? []
        : await this.commentsRepository.listReplies(
            entryId,
            roots.map(root => root.id),
          )

    return { items: toThreads(roots, replies), nextCursor }
  }

  private async requirePublishedPost(entryId: string) {
    if (!await this.commentsRepository.isPublishedPost(entryId)) {
      throw HttpError.notFound(postNotFoundMessage)
    }
  }
}
