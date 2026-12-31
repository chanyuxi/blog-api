import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'

const CODES_BY_STATUS: Partial<Record<number, ApiErrorCode>> = {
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

/** Supply the default API code when an error has no more specific code. */
export function errorCodeForStatus(status: number): ApiErrorCode {
  return CODES_BY_STATUS[status]
    ?? (status >= 500 ? ApiErrorCode.InternalError : ApiErrorCode.HttpError)
}
