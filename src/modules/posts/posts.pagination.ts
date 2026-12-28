import type { PostAuthorListCursor, PostPublishedListCursor } from './posts.types'
import type { SQL } from 'drizzle-orm'

import { PostErrorCode, postIdSchema } from '@chanyuxi/blog-contracts/posts'
import { and, eq, ilike, lt, or, sql } from 'drizzle-orm'

import { HttpError } from '@/core/http'
import { entries, profiles } from '@/db/schema/app'

export function authorCursorCondition(
  after?: PostAuthorListCursor,
): SQL | undefined {
  return after
    ? or(
        lt(entries.updatedAt, after.updatedAt),
        and(
          eq(entries.updatedAt, after.updatedAt),
          lt(entries.id, after.id),
        ),
      )
    : undefined
}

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

export function publishedCursorCondition(
  after: PostPublishedListCursor | undefined,
): SQL | undefined {
  return after
    ? or(
        lt(entries.publishedAt, after.publishedAt),
        and(
          eq(entries.publishedAt, after.publishedAt),
          or(
            lt(entries.createdAt, after.createdAt),
            and(
              eq(entries.createdAt, after.createdAt),
              lt(entries.id, after.id),
            ),
          ),
        ),
      )
    : undefined
}

export function publishedSearchCondition(search: string): SQL | undefined {
  if (!search) {
    return undefined
  }

  const pattern = `%${escapeLike(search)}%`

  return or(
    ilike(entries.title, pattern),
    ilike(entries.description, pattern),
    ilike(profiles.displayName, pattern),
    sql`exists (
        select 1
        from app.entry_tags et
        inner join app.tags t on t.id = et.tag_id
        where et.entry_id = ${entries.id} and t.name ilike ${pattern}
      )`,
  )
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`)
}

function invalidCursor() {
  return new HttpError(
    400,
    PostErrorCode.InvalidRequest,
    'The pagination cursor is invalid',
  )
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
