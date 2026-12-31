import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'

import { errorCodeForStatus } from './status-code'

type ErrorFields = ApiErrorResponse['error']['fields']

/** The exception filter sends the message and field errors directly to the client. */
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

  static boostLimitReached() {
    return new HttpError(409, 'Boost limit reached', { code: ApiErrorCode.BoostLimitReached })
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
