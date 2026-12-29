import type { z } from 'zod'

export interface CursorCodec<Item, Cursor> {
  /** Validate an incoming cursor before fetching any records. */
  decode: (value: string) => Cursor
  /** Encode the last item returned to the client. */
  encode: (item: Item) => null | string
}

export interface CursorPage<Item> {
  items: Item[]
  nextCursor: null | string
}

export interface DateCursorOptions {
  base64url?: boolean
  idSchema: z.ZodType<string>
  invalidMessage: string
  separator: string
}

export interface PaginateOptions<Item, Cursor> {
  codec: CursorCodec<Item, Cursor>
  cursor?: string
  /** Fetch up to take rows in cursor order, including the lookahead row. */
  fetch: (take: number, after: Cursor | undefined) => Promise<Item[]>
  limit: number
}
