import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { describe, expect, it } from 'vitest'

import { commentCursor } from '@/modules/interactions/comments/pagination'
import { authorCursor, publishedCursor } from '@/modules/posts/pagination'

const id = '00000000-0000-4000-8000-0000000000ab'
const created = '2026-01-01T00:00:00.000Z'
const published = '2026-01-02T00:00:00.000Z'

describe('date cursors', () => {
  it('preserves the ordered timestamps and original UUID of a published cursor', () => {
    const value = `${published}_${created}_${id.toUpperCase()}`
    const decoded = publishedCursor.decode(value)

    expect(decoded).toEqual({
      createdAt: new Date(created),
      id: id.toUpperCase(),
      publishedAt: new Date(published),
    })

    expect(publishedCursor.encode(decoded)).toBe(value)
  })

  it.each([
    '',
    `2026-01-01_${id}`,
    `2026-02-30T00:00:00.000Z_${id}`,
    `invalid_${id}`,
    `${created}_non-uuid`,
    `${published}_${created}_${id}`,
  ])('rejects invalid author cursors (%s)', (cursor) => {
    expect(() => authorCursor.decode(cursor)).toThrowError(expect.objectContaining({
      code: ApiErrorCode.InvalidRequest,
      message: 'The pagination cursor is invalid',
      status: 400,
    }))
  })

  it('rejects invalid secondary timestamps in published cursors', () => {
    expect(() => publishedCursor.decode(`${published}_invalid_${id}`))
      .toThrowError('The pagination cursor is invalid')
  })

  it.each(['', `${created}|invalid`, `invalid|${id}`, `${created}|${id}|extra`])(
    'keeps the comment-specific error for malformed payloads (%s)',
    (value) => {
      const cursor = Buffer.from(value).toString('base64url')

      expect(() => commentCursor.decode(cursor)).toThrowError(expect.objectContaining({
        code: ApiErrorCode.InvalidRequest,
        message: 'The comment cursor is invalid',
        status: 400,
      }))
    },
  )
})
