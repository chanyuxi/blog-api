import type { IdentifiedRequest } from '../middleware'
import type { ApiErrorResponse } from '@chanyuxi/blog-contracts/api'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Response } from 'express'

import { Catch, HttpException, Logger } from '@nestjs/common'

import { errorCodeForStatus, HttpError } from '../error'

/** Format API errors without exposing unexpected exception messages to clients. */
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

function errorDetail(error: unknown, status: number): ApiErrorResponse['error'] {
  if (error instanceof HttpError) {
    return { code: error.code, fields: error.fields, message: error.message }
  }

  return {
    code: errorCodeForStatus(status),
    message: status >= 500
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
