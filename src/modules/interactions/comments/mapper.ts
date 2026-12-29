import type { CommentRecord } from './interface'
import type { Comment, CommentThread } from '@chanyuxi/blog-contracts/interactions'

export function toComment(comment: CommentRecord): Comment {
  return {
    author: comment.author,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    id: comment.id,
    parentId: comment.parentId,
    updatedAt: comment.updatedAt.toISOString(),
  }
}

export function toThreads(
  roots: CommentRecord[],
  replies: CommentRecord[],
): CommentThread[] {
  const repliesByParent = new Map<string, Comment[]>()

  for (const reply of replies) {
    if (reply.parentId === null) {
      continue
    }

    const siblings = repliesByParent.get(reply.parentId) ?? []

    siblings.push(toComment(reply))
    repliesByParent.set(reply.parentId, siblings)
  }

  return roots.map(root => ({
    ...toComment(root),
    replies: repliesByParent.get(root.id) ?? [],
  }))
}
