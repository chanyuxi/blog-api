import type { PostAuthorListCursor, PostPublishedListCursor } from './types'

import { postIdSchema } from '@chanyuxi/blog-contracts/posts'

import { HttpError } from '@/core/http/error'

export function encodeAuthorCursor(updatedAt: Date, id: string) {
  return `${updatedAt.toISOString()}_${id}`
}

export function encodePublishedCursor(
  publishedAt: Date,
  createdAt: Date,
  id: string,
) {
  return `${publishedAt.toISOString()}_${createdAt.toISOString()}_${id}`
}

export function parseAuthorCursor(cursor: string): PostAuthorListCursor {
  const parts = cursor.split('_')

  if (parts.length !== 2) {
    throw invalidCursor()
  }

  const updatedAt = parseCursorDate(parts[0])
  const id = parts[1]

  if (!updatedAt || id === undefined || !postIdSchema.safeParse(id).success) {
    throw invalidCursor()
  }

  return { id, updatedAt }
}

export function parsePublishedCursor(cursor: string): PostPublishedListCursor {
  const parts = cursor.split('_')

  if (parts.length !== 3) {
    throw invalidCursor()
  }

  const publishedAt = parseCursorDate(parts[0])
  const createdAt = parseCursorDate(parts[1])
  const id = parts[2]

  if (
    !publishedAt
    || !createdAt
    || id === undefined
    || !postIdSchema.safeParse(id).success
  ) {
    throw invalidCursor()
  }

  return { createdAt, id, publishedAt }
}

function invalidCursor() {
  return HttpError.invalidRequest('The pagination cursor is invalid')
}

function parseCursorDate(value: string | undefined) {
  if (value === undefined) {
    return undefined
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime()) || date.toISOString() !== value
    ? undefined
    : date
}
