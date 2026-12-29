import type { Entry } from '@/db/schema/app'
import type { CompiledMarkdownNode } from '@chanyuxi/blog-contracts/markdown'
import type { PostStatus } from '@chanyuxi/blog-contracts/posts'

export interface AuthorPostsRepositoryPort {
  create: (input: PostCreateInput, limit: number) => Promise<Entry | undefined>
  delete: (id: string) => Promise<void>

  findExistingSlugs: (slugs: string[], excludeId?: string) => Promise<string[]>
  getById: (id: string) => Promise<PostEditorRecord | undefined>

  listByAuthor: (
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) => Promise<PostListPage>

  publish: (
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) => Promise<Entry | undefined>

  update: (
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) => Promise<Entry | undefined>
}

export interface PostAuthorListCursor {
  id: string
  updatedAt: Date
}

export interface PostAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface PostCreateInput {
  authorId: string
  contentMd: string
  description: null | string
  kind: Entry['kind']
  render: PostRenderInput
  slug: string
  tags: string[]
  title: string
}

export interface PostDetailRecord extends PostEditorRecord {
  contentJson: CompiledMarkdownNode[] | null
  sourceHash: null | string
}

export interface PostEditorRecord extends PostSummaryRecord {
  compilerVersion: null | number
  contentMd: string
  version: number
}

export interface PostListPage {
  items: PostSummaryRecord[]
  nextCursor: null | string
}

export interface PostPublishedListCursor {
  createdAt: Date
  id: string
  publishedAt: Date
}

export interface PostRenderInput {
  compilerVersion: number
  contentJson: CompiledMarkdownNode[]
  sourceHash: string
}

export interface PostSummaryRecord {
  author: PostAuthorRecord
  commentCount: number
  createdAt: Date
  description: null | string
  id: string
  likeCount: number
  publishedAt: Date | null
  slug: string
  status: PostStatus
  tags: string[]
  title: string
  updatedAt: Date
}

export interface PostUpdatePatch {
  contentMd?: string
  description?: null | string
  render?: PostRenderInput
  slug?: string
  tags?: string[]
  title?: string
}

export interface PublicPostsRepositoryPort {
  getBySlug: (slug: string) => Promise<PostDetailRecord | undefined>

  listPublished: (
    limit: number,
    after: PostPublishedListCursor | undefined,
    search: string,
  ) => Promise<PostListPage>

  updateCompiled: (
    id: string,
    render: PostRenderInput,
    expectedVersion: number,
  ) => Promise<void>
}
