import type {
  PostEditorRecord,
  PostSummaryRecord,
  PostUpdatePatch,
} from '../interface'
import type { Post } from '@/db/schema/app'

export function toPostEditorRecord(
  updated: Post,
  previous: PostEditorRecord,
  patch: PostUpdatePatch,
): PostEditorRecord {
  return {
    ...toPostSummaryRecord(updated, previous, patch.tags),
    compilerVersion: patch.render?.compilerVersion ?? previous.compilerVersion,
    contentMd: updated.contentMd,
    version: updated.version,
  }
}

// Reuse the author and counts from the initial read to avoid a second join.
export function toPostSummaryRecord(
  updated: Post,
  previous: PostSummaryRecord,
  tags = previous.tags,
): PostSummaryRecord {
  return {
    author: previous.author,
    commentCount: previous.commentCount,
    createdAt: updated.createdAt,
    description: updated.description,
    id: updated.id,
    likeCount: previous.likeCount,
    publishedAt: updated.publishedAt,
    status: updated.status,
    tags,
    title: updated.title,
    updatedAt: updated.updatedAt,
  }
}
