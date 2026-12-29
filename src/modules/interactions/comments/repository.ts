import type {
  CommentCreateInput,
  CommentCursor,
  CommentsRepositoryPort,
} from './interface'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'

import { isPublishedPost } from '../sql/queries'

import {
  insertComment,
  softDeleteComment,
  softDeleteReplies,
} from './sql/mutations'
import { mapComment } from './sql/projection'
import {
  selectActiveRoot,
  selectCommentById,
  selectReplies,
  selectTopLevelComments,
} from './sql/queries'

@Injectable()
export class CommentsRepository implements CommentsRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  async createComment(input: CommentCreateInput) {
    const [created] = await insertComment(this.database, input)

    if (!created) {
      throw new Error('Comment insert returned no row')
    }

    return created.id
  }

  async findActiveRootComment(entryId: string, commentId: string) {
    const [comment] = await selectActiveRoot(this.database, entryId, commentId)

    return comment
  }

  async getCommentById(commentId: string) {
    const [comment] = await selectCommentById(this.database, commentId)

    return comment ? mapComment(comment) : undefined
  }

  isPublishedPost(entryId: string) {
    return isPublishedPost(this.database, entryId)
  }

  async listReplies(entryId: string, parentIds: string[]) {
    if (parentIds.length === 0) {
      return []
    }

    const rows = await selectReplies(this.database, entryId, parentIds)

    return rows.map(mapComment)
  }

  async listTopLevelComments(
    entryId: string,
    limit: number,
    after?: CommentCursor,
  ) {
    const rows = await selectTopLevelComments(
      this.database,
      entryId,
      limit,
      after,
    )

    return rows.map(mapComment)
  }

  async softDeleteComment(entryId: string, commentId: string) {
    await this.database.transaction(async (tx) => {
      await softDeleteComment(tx, entryId, commentId)
      // Replies are one level deep, so this hides the rest of the thread.
      await softDeleteReplies(tx, entryId, commentId)
    })
  }
}
