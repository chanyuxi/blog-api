import type { CursorPage, PaginateOptions } from './interface'

export async function paginate<Item, Cursor>({
  codec,
  cursor,
  fetch,
  limit,
}: PaginateOptions<Item, Cursor>): Promise<CursorPage<Item>> {
  const after = cursor === undefined ? undefined : codec.decode(cursor)
  const rows = await fetch(limit + 1, after)

  if (rows.length <= limit) {
    return { items: rows, nextCursor: null }
  }

  const items = rows.slice(0, limit)
  const last = items.at(-1)

  return {
    items,
    nextCursor: last === undefined ? null : codec.encode(last),
  }
}
