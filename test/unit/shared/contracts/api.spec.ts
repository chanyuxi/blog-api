import { randomUUID } from 'node:crypto'

import { ApiErrorCode, apiErrorResponseSchema } from '@chanyuxi/blog-contracts/api'
import { expect, it } from 'vitest'

it('restricts response codes while preserving field validation codes', () => {
  const meta = { requestId: randomUUID() }
  const error = {
    code: ApiErrorCode.InvalidRequest,
    fields: [{ code: 'too_small', path: 'title' }],
    message: 'Invalid title',
  }

  expect(apiErrorResponseSchema.parse({ error, meta })).toEqual({ error, meta })
  expect(apiErrorResponseSchema.safeParse({
    error: { ...error, code: 'UNKNOWN_CODE' },
    meta,
  }).success).toBe(false)
})
