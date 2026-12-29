import type { commentCursor } from './pagination'

export interface CommentAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface CommentCreateInput {
  authorId: string
  body: string
  entryId: string
  parentId: null | string
}

export type CommentCursor = ReturnType<typeof commentCursor.decode>

export interface CommentRecord {
  author: CommentAuthorRecord
  authorId: string
  body: string
  createdAt: Date
  deletedAt: Date | null
  entryId: string
  id: string
  parentId: null | string
  updatedAt: Date
}

export interface CommentsRepositoryPort {
  /** Insert a root comment or a reply and return its ID. */
  createComment: (input: CommentCreateInput) => Promise<string>

  /** Accept a reply target only if it is a visible root on this entry. */
  findActiveRootComment: (
    entryId: string,
    commentId: string,
  ) => Promise<{ id: string } | undefined>

  /** Include deleted comments so repeated deletes can still check ownership. */
  getCommentById: (commentId: string) => Promise<CommentRecord | undefined>

  /** Check that the post is published and has not been soft-deleted. */
  isPublishedPost: (entryId: string) => Promise<boolean>

  /** Load visible replies for the requested roots, oldest first. */
  listReplies: (
    entryId: string,
    parentIds: string[],
  ) => Promise<CommentRecord[]>

  /** Load a page of visible roots after the cursor, newest first. */
  listTopLevelComments: (
    entryId: string,
    limit: number,
    after?: CommentCursor,
  ) => Promise<CommentRecord[]>

  /** Hide the comment and its direct replies in the same transaction. */
  softDeleteComment: (entryId: string, commentId: string) => Promise<void>
}
