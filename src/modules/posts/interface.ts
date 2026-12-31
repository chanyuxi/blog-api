import type { authorCursor, publishedCursor } from './pagination'
import type { Entry } from '@/db/schema/app'
import type { BoostRecord } from '@/shared/boosts/interface'
import type { CompiledMarkdownNode } from '@chanyuxi/blog-contracts/markdown'
import type { Category, HashtagSuggestion, PostListQuery, PostStatus } from '@chanyuxi/blog-contracts/posts'

export interface AuthorPostsRepositoryPort {
  /** Create a draft with hashtags and render. */
  create: (input: PostCreateInput) => Promise<'invalidCategory' | Entry>

  /** Soft-delete a live entry. */
  delete: (id: string) => Promise<void>

  /** Load a live draft or post for editing. The caller checks access. */
  getById: (id: string) => Promise<PostEditorRecord | undefined>

  /** Load the author's posts and drafts by most recent edit, up to limit rows. */
  listByAuthor: (
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) => Promise<PostSummaryRecord[]>

  /** Publish only the expected version. Return undefined on mismatch. */
  publish: (
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) => Promise<'invalidCategory' | Entry | undefined>

  /** Save the patch and its related rows only if the version still matches. */
  update: (
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) => Promise<'invalidCategory' | SavedPost | undefined>
}

export interface DiscoveryRepositoryPort {
  listCategories: () => Promise<Category[]>
  suggestHashtags: (search: string, limit: number) => Promise<HashtagSuggestion[]>
}

export type PostAuthorListCursor = ReturnType<typeof authorCursor.decode>

export interface PostAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface PostCreateInput {
  authorId: string
  categoryId: null | string
  contentMd: string
  description: null | string
  hashtags: string[]
  render: PostRenderInput
  title: string
}

export interface PostDetailRecord extends PostEditorRecord {
  boosts: BoostRecord[]
  contentJson: CompiledMarkdownNode[] | null
  sourceHash: null | string
}

export interface PostEditorRecord extends PostSummaryRecord {
  compilerVersion: null | number
  contentMd: string
  version: number
}

export type PostFilters = Pick<PostListQuery, 'category' | 'hashtag' | 'search'>

export type PostPublishedListCursor = ReturnType<typeof publishedCursor.decode>

export interface PostRenderInput {
  compilerVersion: number
  contentJson: CompiledMarkdownNode[]
  sourceHash: string
}

export interface PostSummaryRecord {
  author: PostAuthorRecord
  boostCount: number
  category: Category | null
  commentCount: number
  createdAt: Date
  description: null | string
  hashtags: string[]
  id: string
  likeCount: number
  publishedAt: Date | null
  status: PostStatus
  title: string
  updatedAt: Date
}

export interface PostUpdatePatch {
  categoryId?: null | string
  contentMd?: string
  description?: null | string
  hashtags?: string[]
  render?: PostRenderInput
  title?: string
}

export interface PublicPostsRepositoryPort {
  /** Include the cached render and the most recent Boosts. */
  getDetailById: (id: string) => Promise<PostDetailRecord | undefined>

  /** Load matching published posts, newest first, up to limit rows. */
  listPublished: (
    limit: number,
    after: PostPublishedListCursor | undefined,
    filters: PostFilters,
  ) => Promise<PostSummaryRecord[]>

  /** Replace the cached render only while the source version still matches. */
  updateCompiled: (
    id: string,
    render: PostRenderInput,
    expectedVersion: number,
  ) => Promise<void>
}

export type SavedPost = {
  category?: Category | null
  hashtags?: string[]
} & Entry
