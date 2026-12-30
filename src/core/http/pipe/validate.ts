import type { PipeTransform } from '@nestjs/common'
import type { ZodType } from 'zod'

import { HttpError } from '../error'

/** Parse input with Zod and report up to ten field issues without their input values. */
export function validate<T>(schema: ZodType<T>): PipeTransform<unknown, T> {
  return {
    transform(value: unknown) {
      const parsed = schema.safeParse(value)

      if (!parsed.success) {
        throw HttpError.invalidRequest(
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
