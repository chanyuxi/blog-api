import type {
  PostEditorRecord,
  PostListPage,
  PostSummaryRecord,
  PostUpdatePatch,
} from './types'
import type { Post } from '@/db/schema/app'
import type {
  PostEditor,
  PostList,
  PostSummary,
} from '@chanyuxi/blog-contracts/posts'

// Reuse the author and counts from the initial read to avoid a second join.
export function summaryFromPost(
  post: Post,
  previous: PostSummaryRecord,
  tags = previous.tags,
): PostSummaryRecord {
  return {
    author: previous.author,
    commentCount: previous.commentCount,
    createdAt: post.createdAt,
    description: post.description,
    id: post.id,
    likeCount: previous.likeCount,
    publishedAt: post.publishedAt,
    slug: post.slug,
    status: post.status,
    tags,
    title: post.title,
    updatedAt: post.updatedAt,
  }
}

export function toEditor(post: PostEditorRecord): PostEditor {
  return {
    ...toSummary(post),
    compilerVersion: post.compilerVersion ?? 0,
    contentMd: post.contentMd,
    version: post.version,
  }
}

export function toPostList(page: PostListPage): PostList {
  return {
    items: page.items.map(toSummary),
    nextCursor: page.nextCursor,
  }
}

export function toSummary(post: PostSummaryRecord): PostSummary {
  return {
    author: post.author,
    commentCount: post.commentCount,
    createdAt: post.createdAt.toISOString(),
    description: post.description,
    id: post.id,
    likeCount: post.likeCount,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    slug: post.slug,
    status: post.status,
    tags: post.tags,
    title: post.title,
    updatedAt: post.updatedAt.toISOString(),
  }
}

export function toUpdatedEditor(
  post: PostEditorRecord,
  updated: Post,
  patch: PostUpdatePatch,
): PostEditor {
  return toEditor({
    ...summaryFromPost(updated, post, patch.tags),
    compilerVersion: patch.render?.compilerVersion ?? post.compilerVersion,
    contentMd: updated.contentMd,
    version: updated.version,
  })
}
