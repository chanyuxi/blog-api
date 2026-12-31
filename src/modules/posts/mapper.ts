import type { PostDetailRecord, PostEditorRecord, PostSummaryRecord } from './interface'
import type { CursorPage } from '@/shared/pagination/interface'
import type {
  PostDetail,
  PostEditor,
  PostList,
  PostSummary,
} from '@chanyuxi/blog-contracts/posts'

import { POST_BOOST_PREVIEW_SIZE } from '@chanyuxi/blog-contracts/interactions'

import { toBoostPreview } from '@/shared/boosts/mapper'

export function toPostDetail(
  post: PostDetailRecord,
  content: PostDetail['content'],
): PostDetail {
  return {
    ...toPostSummary(post),
    ...toBoostPreview({ id: post.id }, post.boostCount, post.boosts, POST_BOOST_PREVIEW_SIZE),
    content,
  }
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
    boostCount: post.boostCount,
    category: post.category,
    commentCount: post.commentCount,
    createdAt: post.createdAt.toISOString(),
    description: post.description,
    hashtags: post.hashtags,
    id: post.id,
    likeCount: post.likeCount,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    status: post.status,
    title: post.title,
    updatedAt: post.updatedAt.toISOString(),
  }
}
