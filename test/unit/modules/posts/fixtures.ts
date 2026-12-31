import type { Post } from '@/db/schema/app'
import type {
  PostDetailRecord,
  PostSummaryRecord,
} from '@/modules/posts/interface'

import { MARKDOWN_COMPILER_VERSION } from '@/modules/posts/rendering/compile'

export const author = { avatarUrl: null, displayName: 'Author', id: 'user-1' }
export const createdAt = new Date('2026-01-01T00:00:00.000Z')
export const updatedAt = new Date('2026-01-02T00:00:00.000Z')

export function makeDetail(
  overrides: Partial<PostDetailRecord> = {},
): PostDetailRecord {
  return {
    author,
    boostCount: 0,
    boosts: [],
    category: null,
    commentCount: 0,
    compilerVersion: MARKDOWN_COMPILER_VERSION,
    contentJson: [],
    contentMd: '',
    createdAt,
    description: null,
    hashtags: [],
    id: 'post-1',
    likeCount: 0,
    publishedAt: null,
    sourceHash: null,
    status: 'draft',
    title: 'Hello',
    updatedAt,
    version: 1,
    ...overrides,
  }
}

export function makePost(overrides: Partial<Post> = {}): Post {
  return {
    authorId: 'user-1',
    categoryId: null,
    contentMd: '',
    createdAt,
    deletedAt: null,
    description: null,
    id: 'post-1',
    kind: 'post',
    lastEditedBy: null,
    publishedAt: null,
    status: 'draft',
    title: 'Hello',
    updatedAt,
    version: 1,
    ...overrides,
  }
}

export function makeSummary(
  overrides: Partial<PostSummaryRecord> = {},
): PostSummaryRecord {
  return {
    author,
    boostCount: 0,
    category: null,
    commentCount: 0,
    createdAt,
    description: null,
    hashtags: [],
    id: '00000000-0000-4000-8000-000000000001',
    likeCount: 0,
    publishedAt: createdAt,
    status: 'published',
    title: 'Hello',
    updatedAt,
    ...overrides,
  }
}
