import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'
import type { PipeTransform } from '@nestjs/common'
import type { ZodType } from 'zod'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: ApiErrorResponse['error']['fields'],
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

// Preserve the blog's per-operation validation codes while keeping request data out of errors.
export function validate<T>(
  schema: ZodType<T>,
  code: string,
): PipeTransform<unknown, T> {
  return {
    transform(value: unknown) {
      const parsed = schema.safeParse(value)

      if (!parsed.success) {
        throw new HttpError(
          400,
          code,
          'The request has an invalid format',
          parsed.error.issues
            .slice(0, 10)
            .map(issue => ({ code: issue.code, path: issue.path.join('.') })),
        )
      }

      return parsed.data
    },
  }
}
