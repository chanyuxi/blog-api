import type {
  PostEditorRecord,
  PostSummaryRecord,
  PostUpdatePatch,
  SavedPost,
} from '../interface'

export function toPostEditorRecord(
  updated: SavedPost,
  previous: PostEditorRecord,
  patch: PostUpdatePatch,
): PostEditorRecord {
  return {
    ...toPostSummaryRecord(updated, previous),
    compilerVersion: patch.render?.compilerVersion ?? previous.compilerVersion,
    contentMd: updated.contentMd,
    version: updated.version,
  }
}

// Reuse the author and counts from the initial read to avoid a second join.
export function toPostSummaryRecord(
  updated: SavedPost,
  previous: PostSummaryRecord,
): PostSummaryRecord {
  return {
    author: previous.author,
    boostCount: previous.boostCount,
    category: updated.category === undefined ? previous.category : updated.category,
    commentCount: previous.commentCount,
    createdAt: updated.createdAt,
    description: updated.description,
    hashtags: updated.hashtags ?? previous.hashtags,
    id: updated.id,
    likeCount: previous.likeCount,
    publishedAt: updated.publishedAt,
    status: updated.status,
    title: updated.title,
    updatedAt: updated.updatedAt,
  }
}
