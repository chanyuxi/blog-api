import { z } from 'zod'

export const DEFAULT_PAGE_SIZE = 20
export const MAX_CURSOR_LENGTH = 200

/** Opaque cursor returned by the previous page; pass it back unchanged. */
export const cursorSchema = z.string().max(MAX_CURSOR_LENGTH)

/** Query parameters shared by cursor-paginated endpoints. */
export function cursorPageQuerySchema(pageSize = DEFAULT_PAGE_SIZE, maxSize = 50) {
  return z.object({
    cursor: cursorSchema.optional(),
    /** Page size; callers should respect the endpoint-specific maximum. */
    limit: z.coerce.number().int().min(1).max(maxSize).default(pageSize),
  })
}

/** One page of results and the cursor for the next page; null means the end. */
export function cursorPageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    /** Null when there are no more results. */
    nextCursor: z.string().nullable(),
  })
}
