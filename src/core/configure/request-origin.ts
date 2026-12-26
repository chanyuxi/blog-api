import type { IdentifiedRequest } from './request-context'
import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'
import type { Request, RequestHandler, Response } from 'express'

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
  res.status(403).json({
    error: { code: 'FORBIDDEN', message: 'Untrusted request origin' },
    meta: { requestId },
  })
}
