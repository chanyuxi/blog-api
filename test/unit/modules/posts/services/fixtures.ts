import type { Post } from '@/db/schema/app'
import type {
  PostDetailRecord,
  PostSummaryRecord,
} from '@/modules/posts/types'

import { MARKDOWN_COMPILER_VERSION } from '@/shared/markdown/compile'

export const author = { avatarUrl: null, displayName: 'Author', id: 'user-1' }
export const createdAt = new Date('2026-01-01T00:00:00.000Z')
export const updatedAt = new Date('2026-01-02T00:00:00.000Z')

export function makeDetail(
  overrides: Partial<PostDetailRecord> = {},
): PostDetailRecord {
  return {
    author,
    commentCount: 0,
    compilerVersion: MARKDOWN_COMPILER_VERSION,
    contentJson: [],
    contentMd: '',
    createdAt,
    description: null,
    id: 'post-1',
    likeCount: 0,
    publishedAt: null,
    slug: 'hello',
    sourceHash: null,
    status: 'draft',
    tags: [],
    title: 'Hello',
    updatedAt,
    version: 1,
    ...overrides,
  }
}

export function makePost(overrides: Partial<Post> = {}): Post {
  return {
    authorId: 'user-1',
    contentMd: '',
    createdAt,
    deletedAt: null,
    description: null,
    id: 'post-1',
    kind: 'post',
    lastEditedBy: null,
    publishedAt: null,
    slug: 'hello',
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
    commentCount: 0,
    createdAt,
    description: null,
    id: '00000000-0000-4000-8000-000000000001',
    likeCount: 0,
    publishedAt: createdAt,
    slug: 'hello',
    status: 'published',
    tags: [],
    title: 'Hello',
    updatedAt,
    ...overrides,
  }
}
