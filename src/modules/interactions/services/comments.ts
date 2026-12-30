import type { CommentsRepositoryPort } from '../comments/interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  Comment,
  CommentList,
  CommentListQuery,
  CommentReplyList,
  CreateCommentRequest,
  DeleteCommentResponse,
  LikeState,
} from '@chanyuxi/blog-contracts/interactions'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http/error'
import { UserProfilesService } from '@/modules/user-profiles/services/profile'
import { paginate } from '@/shared/pagination/paginate'

import { toComment, toCommentThreads } from '../comments/mapper'
import { commentCursor, replyCursor } from '../comments/pagination'
import { CommentsRepository } from '../repository/comments'

const MODERATOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

const commentNotFoundMessage = 'Comment not found'
const forbiddenMessage = 'You do not have permission to delete this comment'
const targetNotFoundMessage = 'The comment being replied to was not found'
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
    const comment = await this.commentsRepository.createComment({
      authorId: userId,
      body: request.body,
      entryId,
      replyToId: request.replyToId ?? null,
    })

    if (comment === 'postNotFound') {
      throw HttpError.notFound(postNotFoundMessage)
    }

    if (comment === 'targetNotFound') {
      throw HttpError.invalidRequest(targetNotFoundMessage, [
        { code: ApiErrorCode.NotFound, path: 'replyToId' },
      ])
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

    if (comment.author.id !== userId) {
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

  async list(entryId: string, query: CommentListQuery, viewerId?: string): Promise<CommentList> {
    const { items: roots, nextCursor } = await paginate({
      ...query,
      codec: commentCursor,
      fetch: async (take, after) => {
        await this.requirePublishedPost(entryId)

        return this.commentsRepository.listTopLevelComments(entryId, take, after, viewerId)
      },
    })
    const replies
      = roots.length === 0
        ? []
        : await this.commentsRepository.listReplyPreviews(
            entryId,
            roots.map(root => root.id),
            viewerId,
          )

    return { items: toCommentThreads(roots, replies), nextCursor }
  }

  async listReplies(
    entryId: string,
    rootId: string,
    query: CommentListQuery,
    viewerId?: string,
  ): Promise<CommentReplyList> {
    const { items, nextCursor } = await paginate({
      ...query,
      codec: replyCursor(rootId),
      fetch: async (take, after) => {
        await this.requirePublishedPost(entryId)
        const rows = await this.commentsRepository.listReplies(entryId, rootId, take, after, viewerId)

        if (!rows) {
          throw HttpError.notFound(commentNotFoundMessage)
        }

        return rows
      },
    })

    return { items: items.map(toComment), nextCursor }
  }

  async setLike(userId: string, entryId: string, commentId: string, liked: boolean): Promise<LikeState> {
    const state = await this.commentsRepository.setLike(entryId, commentId, userId, liked)

    if (!state) {
      throw HttpError.notFound(commentNotFoundMessage)
    }

    return state
  }

  private async requirePublishedPost(entryId: string) {
    if (!await this.commentsRepository.isPublishedPost(entryId)) {
      throw HttpError.notFound(postNotFoundMessage)
    }
  }
}
