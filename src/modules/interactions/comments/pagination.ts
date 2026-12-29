import type { CommentCursor, CommentRecord } from './types'

import { commentIdSchema } from '@chanyuxi/blog-contracts/interactions'

import { HttpError } from '@/core/http/error'

const invalidCursorMessage = 'The comment cursor is invalid'

export function decodeCursor(cursor: string): CommentCursor {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8')
  const separator = decoded.indexOf('|')

  if (separator === -1) {
    throw invalidCursor()
  }

  const time = decoded.slice(0, separator)
  const id = decoded.slice(separator + 1)
  const createdAt = new Date(time)

  if (
    Number.isNaN(createdAt.getTime())
    || createdAt.toISOString() !== time
    || !commentIdSchema.safeParse(id).success
  ) {
    throw invalidCursor()
  }

  return { createdAt, id }
}

export function encodeCursor(comment: Pick<CommentRecord, 'createdAt' | 'id'>) {
  return Buffer.from(
    `${comment.createdAt.toISOString()}|${comment.id}`,
    'utf8',
  ).toString('base64url')
}

function invalidCursor() {
  return HttpError.invalidRequest(invalidCursorMessage)
}
