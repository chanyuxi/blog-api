import type { DateCursorOptions } from './interface'

import { HttpError } from '@/core/http/error'

// The same ordered fields drive the wire format and the database sort.
export function createDateCursor<Key extends string>(
  dates: readonly [Key, ...Key[]],
  { base64url, idSchema, invalidMessage, separator }: DateCursorOptions,
) {
  function decode(cursor: string) {
    const value = base64url ? Buffer.from(cursor, 'base64url').toString('utf8') : cursor
    const parts = value.split(separator)
    const id = parts.pop()

    if (parts.length !== dates.length || id === undefined || !idSchema.safeParse(id).success) {
      throw HttpError.invalidRequest(invalidMessage)
    }

    const timestamps = {} as Record<Key, Date>

    for (const [index, key] of dates.entries()) {
      const part = parts[index]
      const date = new Date(part ?? '')

      if (Number.isNaN(date.getTime()) || date.toISOString() !== part) {
        throw HttpError.invalidRequest(invalidMessage)
      }

      timestamps[key] = date
    }

    return { ...timestamps, id }
  }

  function encode(item: { id: string } & Record<Key, Date | null>) {
    const parts: string[] = []

    for (const key of dates) {
      const date = item[key]

      if (date === null) {
        return null
      }

      parts.push(date.toISOString())
    }

    const value = [...parts, item.id].join(separator)

    return base64url ? Buffer.from(value).toString('base64url') : value
  }

  return { decode, encode, keys: [...dates, 'id'] as const }
}
