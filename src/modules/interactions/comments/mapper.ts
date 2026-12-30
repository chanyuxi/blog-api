import type { CommentRecord, RootCommentRecord } from './interface'
import type { Comment, CommentThread } from '@chanyuxi/blog-contracts/interactions'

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

export function toCommentThreads(
  roots: RootCommentRecord[],
  previews: CommentRecord[],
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

  return roots.map((root) => {
    const replies = byRoot.get(root.id) ?? []
    const last = replies.at(-1)

    return {
      ...toComment(root),
      replies: replies.map(toComment),
      repliesNextCursor: last && replies.length < root.replyCount
        ? replyCursor(root.id).encode(last)
        : null,
      replyCount: root.replyCount,
    }
  })
}
