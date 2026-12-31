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

export const ApiErrorCode = {
  BadGateway: 'BAD_GATEWAY',
  BoostLimitReached: 'BOOST_LIMIT_REACHED',
  Conflict: 'CONFLICT',
  Forbidden: 'FORBIDDEN',
  HttpError: 'HTTP_ERROR',
  InternalError: 'INTERNAL_ERROR',
  InvalidRequest: 'INVALID_REQUEST',
  LimitExceeded: 'LIMIT_EXCEEDED',
  NotFound: 'NOT_FOUND',
  PayloadTooLarge: 'PAYLOAD_TOO_LARGE',
  RateLimited: 'RATE_LIMITED',
  ServiceUnavailable: 'SERVICE_UNAVAILABLE',
  Unauthenticated: 'UNAUTHENTICATED',
  UnsupportedMediaType: 'UNSUPPORTED_MEDIA_TYPE',
  VersionConflict: 'VERSION_CONFLICT',
} as const

export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode]

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.enum(ApiErrorCode),
    fields: z
      .array(z.object({ code: z.string(), path: z.string() }))
      .optional(),
    message: z.string(),
  }),
  meta: apiMetaSchema,
})

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>
