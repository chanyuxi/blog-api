import type { IdentifiedRequest } from './request-context'
import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'
import type { Request, RequestHandler, Response } from 'express'

import { errorCodeForStatus } from '../error'

/** Check write requests against allowed origins, falling back to Sec-Fetch-Site. */
export function originGuard(
  allowedOrigins: ReadonlySet<string>,
): RequestHandler {
  return (req, res, next) => {
    if (isTrustedRequest(req, allowedOrigins)) {
      return next()
    }

    rejectUntrustedOrigin(res, (req as IdentifiedRequest).id)
  }
}

function isTrustedRequest(req: Request, allowedOrigins: ReadonlySet<string>) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return true
  }

  const origin = req.get('origin')

  if (origin === undefined) {
    return req.get('sec-fetch-site') !== 'cross-site'
  }

  return allowedOrigins.has(origin)
}

function rejectUntrustedOrigin(res: Response<ApiErrorResponse>, requestId: string) {
  const status = 403

  res.status(status).json({
    error: { code: errorCodeForStatus(status), message: 'Untrusted request origin' },
    meta: { requestId },
  })
}
