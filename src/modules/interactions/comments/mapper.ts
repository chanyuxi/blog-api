import type { CommentBoostRecord, CommentRecord, RootCommentRecord } from './interface'
import type { Comment, CommentThread } from '@chanyuxi/blog-contracts/interactions'

import { COMMENT_BOOST_PREVIEW_SIZE } from '@chanyuxi/blog-contracts/interactions'

import { toBoost, toBoostPreview } from '@/shared/boosts/mapper'

import { replyCursor } from './pagination'

export function toComment(comment: CommentRecord): Comment {
  const target = comment.replyTo

  return {
    author: comment.author,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    id: comment.id,
    likeCount: comment.likeCount,
    liked: comment.liked,
    replyTo: target && {
      author: {
        avatarUrl: target.avatarUrl,
        displayName: target.displayName,
        id: target.authorId,
      },
      id: target.id,
    },
    rootId: comment.rootId,
    updatedAt: comment.updatedAt.toISOString(),
  }
}

export function toCommentThreadList(
  roots: RootCommentRecord[],
  previews: CommentRecord[],
  boosts: CommentBoostRecord[],
  viewerId?: string,
): CommentThread[] {
  const byRoot = new Map<string, CommentRecord[]>()

  for (const reply of previews) {
    if (reply.rootId === null) {
      continue
    }

    const siblings = byRoot.get(reply.rootId) ?? []

    siblings.push(reply)
    byRoot.set(reply.rootId, siblings)
  }

  const boostsByRoot = new Map<string, CommentBoostRecord[]>()

  for (const boost of boosts) {
    const group = boostsByRoot.get(boost.commentId) ?? []

    group.push(boost)
    boostsByRoot.set(boost.commentId, group)
  }

  return roots.map((root) => {
    const rows = boostsByRoot.get(root.id) ?? []
    const viewerBoost = rows.find(row => row.author.id === viewerId)
    const replies = byRoot.get(root.id) ?? []
    const last = replies.at(-1)

    return {
      ...toComment(root),
      ...toBoostPreview({ commentId: root.id, id: root.entryId }, root.boostCount, rows, COMMENT_BOOST_PREVIEW_SIZE),
      replies: replies.map(toComment),
      repliesNextCursor: last && replies.length < root.replyCount
        ? replyCursor(root.id).encode(last)
        : null,
      replyCount: root.replyCount,
      viewerBoost: viewerBoost ? toBoost(viewerBoost) : null,
    }
  })
}
