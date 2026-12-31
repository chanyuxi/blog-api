import { boostBodySchema, boostIdSchema, boostPreviewSchema, boostSchema, postAuthorSchema } from '@chanyuxi/blog-contracts/content'
import {
  cursorPageQuerySchema,
  cursorPageSchema,
  cursorSchema,
  DEFAULT_PAGE_SIZE,
  MAX_CURSOR_LENGTH,
} from '@chanyuxi/blog-contracts/pagination'
import { z } from 'zod'

export {
  boostBodySchema, boostIdSchema, boostPreviewSchema, boostSchema,
  COMMENT_BOOST_PREVIEW_SIZE, countCodePoints, MAX_BOOST_BODY_LENGTH,
  MAX_BOOSTS_PER_TARGET, POST_BOOST_PREVIEW_SIZE,
} from '@chanyuxi/blog-contracts/content'
export type { Boost, BoostPreview } from '@chanyuxi/blog-contracts/content'

export const BOOST_QUICK_PHRASES = [] as const
export const BOOST_PAGE_SIZE = 30
export const boostListQuerySchema = cursorPageQuerySchema(BOOST_PAGE_SIZE).extend({
  cursor: cursorSchema.regex(/^[a-z0-9_-]+$/i).optional(),
})
export const boostListSchema = cursorPageSchema(boostSchema)
export const putBoostRequestSchema = z.strictObject({ body: boostBodySchema })
export const viewerBoostSchema = boostSchema.nullable()
export const withdrawBoostResponseSchema = z.object({ removed: z.boolean() })
export const deleteBoostResponseSchema = z.object({ id: boostIdSchema })

export type BoostList = z.infer<typeof boostListSchema>
export type BoostListQuery = z.infer<typeof boostListQuerySchema>
export type DeleteBoostResponse = z.infer<typeof deleteBoostResponseSchema>
export type PutBoostRequest = z.infer<typeof putBoostRequestSchema>
export type WithdrawBoostResponse = z.infer<typeof withdrawBoostResponseSchema>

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
  ...boostPreviewSchema.shape,
  /** First few visible replies; load the rest with `repliesNextCursor`. */
  replies: z.array(commentSchema),
  /** Opaque cursor for more replies; null when all replies are loaded. */
  repliesNextCursor: z.string().nullable(),
  /** Total number of visible replies to this root comment. */
  replyCount: z.number().int().nonnegative(),
  viewerBoost: viewerBoostSchema,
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
