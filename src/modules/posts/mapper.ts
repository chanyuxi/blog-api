import type { PostEditorRecord, PostSummaryRecord } from './interface'
import type { CursorPage } from '@/shared/pagination/interface'
import type {
  PostDetail,
  PostEditor,
  PostList,
  PostSummary,
} from '@chanyuxi/blog-contracts/posts'

export function toPostDetail(
  post: PostSummaryRecord,
  content: PostDetail['content'],
): PostDetail {
  return { ...toPostSummary(post), content }
}

export function toPostEditor(post: PostEditorRecord): PostEditor {
  return {
    ...toPostSummary(post),
    compilerVersion: post.compilerVersion ?? 0,
    contentMd: post.contentMd,
    version: post.version,
  }
}

export function toPostList(page: CursorPage<PostSummaryRecord>): PostList {
  return {
    items: page.items.map(toPostSummary),
    nextCursor: page.nextCursor,
  }
}

export function toPostSummary(post: PostSummaryRecord): PostSummary {
  return {
    author: post.author,
    commentCount: post.commentCount,
    createdAt: post.createdAt.toISOString(),
    description: post.description,
    id: post.id,
    likeCount: post.likeCount,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    status: post.status,
    tags: post.tags,
    title: post.title,
    updatedAt: post.updatedAt.toISOString(),
  }
}
