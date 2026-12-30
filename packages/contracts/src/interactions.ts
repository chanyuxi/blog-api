import {
  cursorPageQuerySchema,
  cursorPageSchema,
  DEFAULT_PAGE_SIZE,
  MAX_CURSOR_LENGTH,
} from '@chanyuxi/blog-contracts/pagination'
import { postAuthorSchema } from '@chanyuxi/blog-contracts/posts'
import { z } from 'zod'

export const COMMENT_PAGE_SIZE = DEFAULT_PAGE_SIZE
export const COMMENT_REPLY_PREVIEW_SIZE = 3
export const MAX_COMMENT_BODY_LENGTH = 2000
export const MAX_COMMENT_CURSOR_LENGTH = MAX_CURSOR_LENGTH

export const commentIdSchema = z.string().uuid().toLowerCase()

export const commentBodySchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_COMMENT_BODY_LENGTH)

export const createCommentRequestSchema = z.strictObject({
  body: commentBodySchema,
  /** Root comment ID to reply to; omit to create a top-level comment. */
  replyToId: commentIdSchema.optional(),
})

export const commentListQuerySchema = cursorPageQuerySchema(COMMENT_PAGE_SIZE)

export const likeStateSchema = z.object({
  likeCount: z.number().int().nonnegative(),
  /** Whether the current caller has liked the target. */
  liked: z.boolean(),
})

export const commentSchema = likeStateSchema.extend({
  author: postAuthorSchema,
  body: z.string(),
  /** ISO-8601 creation timestamp. */
  createdAt: z.string(),
  id: z.string(),
  /** Author and ID of the comment being replied to; null for top-level comments. */
  replyTo: z.object({
    author: postAuthorSchema,
    id: z.string(),
  }).nullable(),
  /** Top-level comment this reply belongs to; null for top-level comments. */
  rootId: z.string().nullable(),
  /** ISO-8601 last-update timestamp. */
  updatedAt: z.string(),
})

export const commentThreadSchema = commentSchema.extend({
  /** First few visible replies; load the rest with `repliesNextCursor`. */
  replies: z.array(commentSchema),
  /** Opaque cursor for more replies; null when all replies are loaded. */
  repliesNextCursor: z.string().nullable(),
  /** Total number of visible replies to this root comment. */
  replyCount: z.number().int().nonnegative(),
})

export const commentListSchema = cursorPageSchema(commentThreadSchema)
export const commentReplyListSchema = cursorPageSchema(commentSchema)

/** Deleting is idempotent; a repeated delete returns the same comment ID. */
export const deleteCommentResponseSchema = z.object({
  id: z.string(),
})

export type Comment = z.infer<typeof commentSchema>
export type CommentList = z.infer<typeof commentListSchema>
export type CommentListQuery = z.infer<typeof commentListQuerySchema>
export type CommentReplyList = z.infer<typeof commentReplyListSchema>
export type CommentThread = z.infer<typeof commentThreadSchema>
export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>
export type DeleteCommentResponse = z.infer<typeof deleteCommentResponseSchema>
export type LikeState = z.infer<typeof likeStateSchema>
