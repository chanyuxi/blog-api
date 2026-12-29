import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'

type ErrorFields = ApiErrorResponse['error']['fields']

const codesByStatus: Partial<Record<number, ApiErrorCode>> = {
  400: ApiErrorCode.InvalidRequest,
  401: ApiErrorCode.Unauthenticated,
  403: ApiErrorCode.Forbidden,
  404: ApiErrorCode.NotFound,
  409: ApiErrorCode.Conflict,
  413: ApiErrorCode.PayloadTooLarge,
  415: ApiErrorCode.UnsupportedMediaType,
  429: ApiErrorCode.RateLimited,
  502: ApiErrorCode.BadGateway,
  503: ApiErrorCode.ServiceUnavailable,
}

export class HttpError extends Error {
  readonly code: ApiErrorCode
  readonly fields?: ErrorFields

  private constructor(
    readonly status: number,
    message: string,
    options: { code?: ApiErrorCode, fields?: ErrorFields } = {},
  ) {
    super(message)
    this.name = 'HttpError'
    this.code = options.code ?? errorCodeForStatus(status)
    this.fields = options.fields
  }

  static badGateway(message: string) {
    return new HttpError(502, message)
  }

  static conflict(message: string, fields?: ErrorFields) {
    return new HttpError(409, message, { fields })
  }

  static forbidden(message: string) {
    return new HttpError(403, message)
  }

  static invalidRequest(message: string, fields?: ErrorFields) {
    return new HttpError(400, message, { fields })
  }

  static limitExceeded(message: string) {
    return new HttpError(403, message, { code: ApiErrorCode.LimitExceeded })
  }

  static notFound(message: string) {
    return new HttpError(404, message)
  }

  static serviceUnavailable(message: string, fields?: ErrorFields) {
    return new HttpError(503, message, { fields })
  }

  static versionConflict(message: string) {
    return new HttpError(409, message, { code: ApiErrorCode.VersionConflict })
  }
}

export function errorCodeForStatus(status: number): ApiErrorCode {
  return codesByStatus[status]
    ?? (status >= 500 ? ApiErrorCode.InternalError : ApiErrorCode.HttpError)
}
