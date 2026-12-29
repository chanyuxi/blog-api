import { expect, it } from 'vitest'

import { errorCodeForStatus } from '@/core/http/error'

it.each([
  [400, 'INVALID_REQUEST'],
  [401, 'UNAUTHENTICATED'],
  [403, 'FORBIDDEN'],
  [404, 'NOT_FOUND'],
  [409, 'CONFLICT'],
  [413, 'PAYLOAD_TOO_LARGE'],
  [415, 'UNSUPPORTED_MEDIA_TYPE'],
  [429, 'RATE_LIMITED'],
  [502, 'BAD_GATEWAY'],
  [503, 'SERVICE_UNAVAILABLE'],
  [418, 'HTTP_ERROR'],
  [500, 'INTERNAL_ERROR'],
  [504, 'INTERNAL_ERROR'],
] as const)('maps HTTP %i to %s by default', (status, code) => {
  expect(errorCodeForStatus(status)).toBe(code)
})
