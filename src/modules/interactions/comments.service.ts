import type {
  CommentCursor,
  CommentRecord,
  InteractionsRepositoryPort,
} from './interactions.repository'
import type { UserProfilesPort } from '@/modules/user-profiles/user-profiles.service'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  Comment,
  CommentList,
  CommentListQuery,
  CreateCommentRequest,
  DeleteCommentResponse,
} from '@chanyuxi/blog-contracts/interactions'

import {
  CommentErrorCode,
  commentIdSchema,
} from '@chanyuxi/blog-contracts/interactions'
import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http'
import { UserProfilesService } from '@/modules/user-profiles/user-profiles.service'

import { InteractionsRepository } from './interactions.repository'

const MODERATOR_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'owner'])

const commentNotFoundMessage = 'Comment not found'
const forbiddenMessage = 'You do not have permission to delete this comment'
const invalidCursorMessage = 'The comment cursor is invalid'
const parentNotFoundMessage = 'The comment being replied to was not found'
const postNotFoundMessage = 'Post not found'

@Injectable()
export class CommentsService {
  constructor(
    @Inject(InteractionsRepository)
    private readonly repository: InteractionsRepositoryPort,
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
        throw new HttpError(
          400,
          CommentErrorCode.ParentNotFound,
          parentNotFoundMessage,
        )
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
      throw new HttpError(404, CommentErrorCode.NotFound, commentNotFoundMessage)
    }

    if (comment.authorId !== userId) {
      const role = await this.profiles.getRole(userId)

      if (role === undefined || !MODERATOR_ROLES.has(role)) {
        throw new HttpError(403, CommentErrorCode.Forbidden, forbiddenMessage)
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
    const repliesByParent = new Map<string, CommentRecord[]>()

    for (const reply of replies) {
      if (reply.parentId === null) {
        continue
      }

      const siblings = repliesByParent.get(reply.parentId) ?? []

      siblings.push(reply)
      repliesByParent.set(reply.parentId, siblings)
    }

    return {
      items: roots.map(root => ({
        ...toComment(root),
        replies: (repliesByParent.get(root.id) ?? []).map(toComment),
      })),
      nextCursor,
    }
  }

  private async requireEntry(slug: string) {
    const entryId = await this.repository.findPublishedEntryIdBySlug(slug)

    if (entryId === undefined) {
      throw new HttpError(404, CommentErrorCode.NotFound, postNotFoundMessage)
    }

    return entryId
  }
}

function decodeCursor(cursor: string): CommentCursor {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8')
  const separator = decoded.indexOf('|')

  if (separator === -1) {
    throw invalidCursor()
  }

  const time = decoded.slice(0, separator)
  const id = decoded.slice(separator + 1)
  const createdAt = new Date(time)

  if (
    Number.isNaN(createdAt.getTime())
    || createdAt.toISOString() !== time
    || !commentIdSchema.safeParse(id).success
  ) {
    throw invalidCursor()
  }

  return { createdAt, id }
}

function encodeCursor(comment: Pick<CommentRecord, 'createdAt' | 'id'>) {
  return Buffer.from(
    `${comment.createdAt.toISOString()}|${comment.id}`,
    'utf8',
  ).toString('base64url')
}

function invalidCursor() {
  return new HttpError(400, CommentErrorCode.InvalidRequest, invalidCursorMessage)
}

function toComment(comment: CommentRecord): Comment {
  return {
    author: comment.author,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    id: comment.id,
    parentId: comment.parentId,
    updatedAt: comment.updatedAt.toISOString(),
  }
}
