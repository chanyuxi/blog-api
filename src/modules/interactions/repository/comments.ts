import type {
  CommentCreateInput,
  CommentCursor,
  CommentsRepositoryPort,
} from '../comments/interface'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'

import { selectCommentBoosts } from './sql/boosts/queries'
import {
  deleteCommentLike,
  insertComment,
  insertCommentLike,
  softDeleteComment,
  softDeleteReplies,
} from './sql/comments/mutations'
import {
  lockActiveComment,
  selectActiveRoot,
  selectCommentById,
  selectCommentLikeCount,
  selectReplies,
  selectReplyPreviews,
  selectTopLevelComments,
} from './sql/comments/queries'
import { isPublishedPost, lockPublishedPost } from './sql/queries'

@Injectable()
export class CommentsRepository implements CommentsRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  async createComment(input: CommentCreateInput) {
    return this.database.transaction(async (tx) => {
      if (!await lockPublishedPost(tx, input.entryId)) {
        return 'postNotFound' as const
      }

      let rootId = null

      if (input.replyToId !== null) {
        const [target] = await lockActiveComment(tx, input.entryId, input.replyToId)

        if (!target) {
          return 'targetNotFound' as const
        }

        rootId = target.rootId
      }

      const [created] = await insertComment(tx, input, rootId)

      if (!created) {
        throw new Error('Comment insert returned no row')
      }

      const [comment] = await selectCommentById(tx, created.id)

      if (!comment) {
        throw new Error('Created comment was not found')
      }

      return comment
    })
  }

  async getCommentById(commentId: string) {
    const [comment] = await selectCommentById(this.database, commentId)

    return comment
  }

  isPublishedPost(entryId: string) {
    return isPublishedPost(this.database, entryId)
  }

  listBoostPreviews(entryId: string, rootIds: string[], viewerId?: string) {
    return selectCommentBoosts(this.database, entryId, rootIds, viewerId)
  }

  async listReplies(
    entryId: string,
    rootId: string,
    limit: number,
    after?: CommentCursor,
    viewerId?: string,
  ) {
    const [root] = await selectActiveRoot(this.database, entryId, rootId)

    if (!root) {
      return undefined
    }

    return selectReplies(this.database, entryId, rootId, limit, after, viewerId)
  }

  async listReplyPreviews(entryId: string, rootIds: string[], viewerId?: string) {
    return selectReplyPreviews(this.database, entryId, rootIds, viewerId)
  }

  async listTopLevelComments(
    entryId: string,
    limit: number,
    after?: CommentCursor,
    viewerId?: string,
  ) {
    return selectTopLevelComments(this.database, entryId, limit, after, viewerId)
  }

  async setLike(entryId: string, commentId: string, userId: string, liked: boolean) {
    return this.database.transaction(async (tx) => {
      if (!await lockPublishedPost(tx, entryId)) {
        return undefined
      }

      const [target] = await lockActiveComment(tx, entryId, commentId)

      if (!target) {
        return undefined
      }

      if (liked) {
        await insertCommentLike(tx, commentId, userId)
      }
      else {
        await deleteCommentLike(tx, commentId, userId)
      }

      const [result] = await selectCommentLikeCount(tx, commentId)

      return { likeCount: result!.likeCount, liked }
    })
  }

  async softDeleteComment(entryId: string, commentId: string) {
    await this.database.transaction(async (tx) => {
      await softDeleteComment(tx, entryId, commentId)
      // Only roots own replies. Removing a reply preserves the conversation.
      await softDeleteReplies(tx, entryId, commentId)
    })
  }
}
