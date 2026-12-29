import type { CommentRecord } from '../interface'
import type { selectCommentById } from './queries'

type CommentRow = Awaited<ReturnType<typeof selectCommentById>>[number]

export function mapComment(row: CommentRow): CommentRecord {
  return {
    author: {
      avatarUrl: row.authorAvatarUrl,
      displayName: row.authorDisplayName,
      id: row.authorId,
    },
    authorId: row.authorId,
    body: row.body,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
    entryId: row.entryId,
    id: row.id,
    parentId: row.parentId,
    updatedAt: row.updatedAt,
  }
}
