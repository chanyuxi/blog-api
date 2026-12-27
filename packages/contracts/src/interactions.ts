import { postAuthorSchema } from '@chanyuxi/blog-contracts/posts'
import { z } from 'zod'

export const COMMENT_PAGE_SIZE = 20
export const MAX_COMMENT_BODY_LENGTH = 2000
export const MAX_COMMENT_CURSOR_LENGTH = 200

export const CommentErrorCode = {
  Forbidden: 'COMMENT_FORBIDDEN',
  InvalidRequest: 'COMMENT_INVALID',
  NotFound: 'COMMENT_NOT_FOUND',
  ParentNotFound: 'COMMENT_PARENT_NOT_FOUND',
} as const

export const LikeErrorCode = {
  InvalidRequest: 'LIKE_INVALID',
  NotFound: 'LIKE_NOT_FOUND',
} as const

export const commentIdSchema = z.string().uuid()

export const commentBodySchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_COMMENT_BODY_LENGTH)

export const createCommentRequestSchema = z.object({
  body: commentBodySchema,
  parentId: commentIdSchema.optional(),
})

export const commentListQuerySchema = z.object({
  cursor: z.string().max(MAX_COMMENT_CURSOR_LENGTH).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(COMMENT_PAGE_SIZE),
})

export const commentSchema = z.object({
  author: postAuthorSchema,
  body: z.string(),
  createdAt: z.string(),
  id: z.string(),
  parentId: z.string().nullable(),
  updatedAt: z.string(),
})

export const commentThreadSchema = commentSchema.extend({
  replies: z.array(commentSchema),
})

export const commentListSchema = z.object({
  items: z.array(commentThreadSchema),
  nextCursor: z.string().nullable(),
})

export const deleteCommentResponseSchema = z.object({
  id: z.string(),
})

export const likeStateSchema = z.object({
  likeCount: z.number().int().nonnegative(),
  liked: z.boolean(),
})

export type Comment = z.infer<typeof commentSchema>
export type CommentList = z.infer<typeof commentListSchema>
export type CommentListQuery = z.infer<typeof commentListQuerySchema>
export type CommentThread = z.infer<typeof commentThreadSchema>
export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>
export type DeleteCommentResponse = z.infer<typeof deleteCommentResponseSchema>
export type LikeState = z.infer<typeof likeStateSchema>
