import { compiledMarkdownNodeSchema } from '@chanyuxi/blog-contracts/markdown'
import {
  cursorPageQuerySchema,
  cursorPageSchema,
  cursorSchema,
  DEFAULT_PAGE_SIZE,
} from '@chanyuxi/blog-contracts/pagination'
import { z } from 'zod'

export const POST_STATUSES = ['draft', 'published'] as const
export const MAX_POST_CONTENT_LENGTH = 200_000
export const MAX_POST_DESCRIPTION_LENGTH = 400
export const MAX_POST_SEARCH_LENGTH = 80
export const MAX_POST_TAG_LENGTH = 24
export const MAX_POST_TAGS = 8
export const MAX_POST_TITLE_LENGTH = 160
export const POST_PAGE_SIZE = DEFAULT_PAGE_SIZE
export type PostStatus = (typeof POST_STATUSES)[number]

export const postStatusSchema = z.enum(POST_STATUSES)

export const postIdSchema = z.string().uuid().toLowerCase()

export const postAuthorSchema = z.object({
  avatarUrl: z.string().nullable(),
  displayName: z.string().nullable(),
  id: z.string(),
})

export const postSummarySchema = z.object({
  author: postAuthorSchema,
  commentCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  description: z.string().nullable(),
  id: postIdSchema,
  likeCount: z.number().int().nonnegative(),
  publishedAt: z.string().nullable(),
  status: postStatusSchema,
  tags: z.array(z.string()),
  title: z.string(),
  updatedAt: z.string(),
})

export const postDetailSchema = postSummarySchema.extend({
  content: z.array(compiledMarkdownNodeSchema),
})

export const postEditorSchema = postSummarySchema.extend({
  compilerVersion: z.number().int(),
  contentMd: z.string(),
  version: z.number().int(),
})

export const postListQuerySchema = cursorPageQuerySchema(POST_PAGE_SIZE).extend({
  cursor: cursorSchema.min(1).optional(),
  search: z.string().trim().max(MAX_POST_SEARCH_LENGTH).default(''),
})

export const postListSchema = cursorPageSchema(postSummarySchema)

export const deletePostResponseSchema = z.object({
  id: postIdSchema,
})

export const createPostRequestSchema = z.object({
  contentMd: z.string().max(MAX_POST_CONTENT_LENGTH).optional(),
  description: z.string().trim().max(MAX_POST_DESCRIPTION_LENGTH).optional(),
  tags: z
    .array(z.string().trim().min(1).max(MAX_POST_TAG_LENGTH))
    .max(MAX_POST_TAGS)
    .optional(),
  title: z.string().trim().min(1).max(MAX_POST_TITLE_LENGTH),
})

export const updatePostRequestSchema = z.object({
  contentMd: z.string().max(MAX_POST_CONTENT_LENGTH).optional(),
  description: z
    .string()
    .trim()
    .max(MAX_POST_DESCRIPTION_LENGTH)
    .nullable()
    .optional(),
  tags: z
    .array(z.string().trim().min(1).max(MAX_POST_TAG_LENGTH))
    .max(MAX_POST_TAGS)
    .optional(),
  title: z.string().trim().min(1).max(MAX_POST_TITLE_LENGTH).optional(),
  version: z.number().int().positive(),
})

export const publishPostRequestSchema = z.object({
  version: z.number().int().positive(),
})

export type CreatePostRequest = z.infer<typeof createPostRequestSchema>
export type DeletePostResponse = z.infer<typeof deletePostResponseSchema>
export type PostAuthor = z.infer<typeof postAuthorSchema>
export type PostDetail = z.infer<typeof postDetailSchema>
export type PostEditor = z.infer<typeof postEditorSchema>
export type PostList = z.infer<typeof postListSchema>
export type PostListQuery = z.infer<typeof postListQuerySchema>
export type PostSummary = z.infer<typeof postSummarySchema>

export type PublishPostRequest = z.infer<typeof publishPostRequestSchema>
export type UpdatePostRequest = z.infer<typeof updatePostRequestSchema>
