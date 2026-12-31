import {
  boostPreviewSchema,
  countCodePoints,
  postAuthorSchema,
  singleLineSchema,
} from '@chanyuxi/blog-contracts/content'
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
export const MAX_POST_HASHTAG_LENGTH = 24
export const MAX_POST_HASHTAGS = 8
export const MAX_POST_TITLE_LENGTH = 160
export const POST_PAGE_SIZE = DEFAULT_PAGE_SIZE
export type PostStatus = (typeof POST_STATUSES)[number]

export const postStatusSchema = z.enum(POST_STATUSES)

/** Canonical article identifier; public URLs use this UUID, not a slug. */
export const postIdSchema = z.string().uuid().toLowerCase()

export {
  countCodePoints,
  postAuthorSchema,
} from '@chanyuxi/blog-contracts/content'
export type { PostAuthor } from '@chanyuxi/blog-contracts/content'

export const categoryIdSchema = z.uuid().toLowerCase()
export const categorySlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const categorySchema = z.object({
  description: z.string().nullable(),
  id: categoryIdSchema,
  name: z.string(),
  slug: categorySlugSchema,
})
export const categoryListSchema = z.array(categorySchema)

export function cleanHashtag(value: string): string {
  return value.normalize('NFC').trim().replace(/^#/, '').trim()
}

export function hashtagKey(name: string): string {
  return name.toLowerCase()
}

const hashtagSearchSchema = singleLineSchema
  .transform(cleanHashtag)
  .refine(
    name =>
      !name.startsWith('#') && countCodePoints(name) <= MAX_POST_HASHTAG_LENGTH,
  )

export const hashtagSchema = hashtagSearchSchema.refine(
  name => name.length > 0,
)
const hashtagsSchema = z.array(hashtagSchema).max(MAX_POST_HASHTAGS)

export const hashtagSuggestionSchema = z.object({ name: hashtagSchema })
export const hashtagListSchema = z.array(hashtagSuggestionSchema)
export const hashtagListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  search: hashtagSearchSchema.default(''),
})

export const postSummarySchema = z.object({
  author: postAuthorSchema,
  boostCount: boostPreviewSchema.shape.boostCount,
  category: categorySchema.nullable(),
  /** Derived count of visible comments. */
  commentCount: z.number().int().nonnegative(),
  /** ISO-8601 creation timestamp. */
  createdAt: z.string(),
  /** Null when the article has no summary. */
  description: z.string().nullable(),
  hashtags: hashtagsSchema,
  id: postIdSchema,
  /** Derived count of active likes. */
  likeCount: z.number().int().nonnegative(),
  /** ISO-8601 publication time; null while the article is a draft. */
  publishedAt: z.string().nullable(),
  /** Drafts are visible only to their author. */
  status: postStatusSchema,
  title: z.string(),
  /** ISO-8601 last-update timestamp. */
  updatedAt: z.string(),
})

export const postDetailSchema = postSummarySchema.extend({
  ...boostPreviewSchema.shape,
  /** Compiled render tree derived from contentMd; safe to display directly. */
  content: z.array(compiledMarkdownNodeSchema),
})

export const postEditorSchema = postSummarySchema.extend({
  /** Markdown compiler format version; not an article revision. */
  compilerVersion: z.number().int(),
  /** Author-edited Markdown source; render `content` instead of parsing this. */
  contentMd: z.string(),
  /** Optimistic concurrency token echoed by updates and publishes. */
  version: z.number().int(),
})

export const authorPostListQuerySchema = cursorPageQuerySchema(
  POST_PAGE_SIZE,
).extend({
  cursor: cursorSchema.min(1).optional(),
})

export const postListQuerySchema = authorPostListQuerySchema.extend({
  category: categorySlugSchema.optional(),
  hashtag: hashtagSchema.optional(),
  /** Trimmed search term; an empty string disables filtering. */
  search: z.string().trim().max(MAX_POST_SEARCH_LENGTH).default(''),
})

export const postListSchema = cursorPageSchema(postSummarySchema)

export const deletePostResponseSchema = z.object({
  id: postIdSchema,
})

/** Creates a new draft; the article becomes public only after publishing. */
export const createPostRequestSchema = z.strictObject({
  categoryId: categoryIdSchema.nullable().optional(),
  contentMd: z.string().max(MAX_POST_CONTENT_LENGTH).optional(),
  /** Optional summary shown in article lists. */
  description: z.string().trim().max(MAX_POST_DESCRIPTION_LENGTH).optional(),
  hashtags: hashtagsSchema.optional(),
  title: z.string().trim().min(1).max(MAX_POST_TITLE_LENGTH),
})

export const updatePostRequestSchema = z.strictObject({
  categoryId: categoryIdSchema.nullable().optional(),
  contentMd: z.string().max(MAX_POST_CONTENT_LENGTH).optional(),
  /** Null clears the summary; omitting the field keeps the current one. */
  description: z
    .string()
    .trim()
    .max(MAX_POST_DESCRIPTION_LENGTH)
    .nullable()
    .optional(),
  hashtags: hashtagsSchema.optional(),
  title: z.string().trim().min(1).max(MAX_POST_TITLE_LENGTH).optional(),
  /** Optimistic concurrency token from the latest read. */
  version: z.number().int().positive(),
})

export const publishPostRequestSchema = z.object({
  /** Current version; publishing fails with 409 when it has changed. */
  version: z.number().int().positive(),
})

export type AuthorPostListQuery = z.infer<typeof authorPostListQuerySchema>
export type Category = z.infer<typeof categorySchema>
export type CreatePostRequest = z.infer<typeof createPostRequestSchema>
export type DeletePostResponse = z.infer<typeof deletePostResponseSchema>
export type HashtagListQuery = z.infer<typeof hashtagListQuerySchema>
export type HashtagSuggestion = z.infer<typeof hashtagSuggestionSchema>
export type PostDetail = z.infer<typeof postDetailSchema>
export type PostEditor = z.infer<typeof postEditorSchema>
export type PostList = z.infer<typeof postListSchema>
export type PostListQuery = z.infer<typeof postListQuerySchema>
export type PostSummary = z.infer<typeof postSummarySchema>

export type PublishPostRequest = z.infer<typeof publishPostRequestSchema>
export type UpdatePostRequest = z.infer<typeof updatePostRequestSchema>
