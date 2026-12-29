import { z } from 'zod'

export const DEFAULT_PAGE_SIZE = 20
export const MAX_CURSOR_LENGTH = 200

export const cursorSchema = z.string().max(MAX_CURSOR_LENGTH)

export function cursorPageQuerySchema(pageSize = DEFAULT_PAGE_SIZE, maxSize = 50) {
  return z.object({
    cursor: cursorSchema.optional(),
    limit: z.coerce.number().int().min(1).max(maxSize).default(pageSize),
  })
}

export function cursorPageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  })
}
