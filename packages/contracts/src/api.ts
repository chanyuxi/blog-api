import { z } from 'zod'

export const apiMetaSchema = z.object({ requestId: z.uuid() })

export type ApiMeta = z.infer<typeof apiMetaSchema>

export interface ApiSuccessResponse<T> {
  data: T
  meta: ApiMeta
}

export function apiSuccessResponseSchema<T extends z.ZodType>(data: T) {
  return z.object({ data, meta: apiMetaSchema })
}

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    fields: z
      .array(z.object({ code: z.string(), path: z.string() }))
      .optional(),
    message: z.string(),
  }),
  meta: apiMetaSchema,
})

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>
