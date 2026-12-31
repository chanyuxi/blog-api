import type { commentCursor } from './pagination'
import type { BoostRecord } from '@/shared/boosts/interface'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

export interface CommentAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface CommentBoostRecord extends BoostRecord {
  commentId: string
}

export interface CommentCreateInput {
  authorId: string
  body: string
  entryId: string
  replyToId: null | string
}

export type CommentCursor = ReturnType<typeof commentCursor.decode>

export interface CommentRecord extends LikeState {
  author: CommentAuthorRecord
  body: string
  createdAt: Date
  deletedAt: Date | null
  entryId: string
  id: string
  replyTo: {
    authorId: string
    avatarUrl: null | string
    displayName: null | string
    id: string
  } | null
  rootId: null | string
  updatedAt: Date
}

export interface CommentsRepositoryPort {
  createComment: (input: CommentCreateInput) => Promise<'postNotFound' | 'targetNotFound' | CommentRecord>

  /** Include deleted comments so repeated deletes can still check ownership. */
  getCommentById: (commentId: string) => Promise<CommentRecord | undefined>

  isPublishedPost: (entryId: string) => Promise<boolean>

  listBoostPreviews: (entryId: string, rootIds: string[], viewerId?: string) => Promise<CommentBoostRecord[]>

  /** Return undefined if the requested root is missing, a reply, or hidden. */
  listReplies: (
    entryId: string,
    rootId: string,
    limit: number,
    after?: CommentCursor,
    viewerId?: string,
  ) => Promise<CommentRecord[] | undefined>

  listReplyPreviews: (
    entryId: string,
    rootIds: string[],
    viewerId?: string,
  ) => Promise<CommentRecord[]>

  listTopLevelComments: (
    entryId: string,
    limit: number,
    after?: CommentCursor,
    viewerId?: string,
  ) => Promise<RootCommentRecord[]>

  setLike: (
    entryId: string,
    commentId: string,
    userId: string,
    liked: boolean,
  ) => Promise<LikeState | undefined>

  softDeleteComment: (entryId: string, commentId: string) => Promise<void>
}

export interface RootCommentRecord extends CommentRecord {
  boostCount: number
  replyCount: number
}
