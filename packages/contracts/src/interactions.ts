import {
  cursorPageQuerySchema,
  cursorPageSchema,
  DEFAULT_PAGE_SIZE,
  MAX_CURSOR_LENGTH,
} from '@chanyuxi/blog-contracts/pagination'
import { postAuthorSchema } from '@chanyuxi/blog-contracts/posts'
import { z } from 'zod'

export const COMMENT_PAGE_SIZE = DEFAULT_PAGE_SIZE
export const MAX_COMMENT_BODY_LENGTH = 2000
export const MAX_COMMENT_CURSOR_LENGTH = MAX_CURSOR_LENGTH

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

export const commentListQuerySchema = cursorPageQuerySchema(COMMENT_PAGE_SIZE)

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

export const commentListSchema = cursorPageSchema(commentThreadSchema)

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
