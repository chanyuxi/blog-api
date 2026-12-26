import type { IdentifiedRequest } from './configure/request-context'
import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Response } from 'express'

import { AuthErrorCode } from '@chanyuxi/blog-contracts/auth'
import { Catch, HttpException, Logger } from '@nestjs/common'

import { HttpError } from './http'

const codes: Record<number, string> = {
  400: 'INVALID_REQUEST',
  401: AuthErrorCode.Unauthenticated,
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name)

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp()
    const req = http.getRequest<IdentifiedRequest>()
    const res = http.getResponse<Response<ApiErrorResponse>>()

    if (res.headersSent) {
      res.end()

      return
    }

    const status = httpStatus(error)

    if (status >= 500) {
      this.logger.error(
        {
          err: error,
          method: req.method,
          requestId: req.id,
          status,
        },
        'Request failed',
      )
    }

    res.setHeader('Cache-Control', 'no-store')
    res
      .status(status)
      .json({ error: errorDetail(error, status), meta: { requestId: req.id } })
  }
}

function errorDetail(error: unknown, status: number) {
  if (error instanceof HttpError) {
    return { code: error.code, fields: error.fields, message: error.message }
  }

  const serverError = status >= 500

  return {
    code: codes[status] ?? (serverError ? 'INTERNAL_ERROR' : 'HTTP_ERROR'),
    message: serverError
      ? 'Unable to process the request'
      : 'The request could not be completed',
  }
}

function httpStatus(error: unknown): number {
  if (error instanceof HttpError) {
    return error.status
  }

  if (error instanceof HttpException) {
    return error.getStatus()
  }

  // Express may reject the payload before it reaches the Nest route.
  if (error instanceof Error && 'status' in error && error.status === 413) {
    return 413
  }

  return 500
}
