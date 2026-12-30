import type { AppConfig } from '@/core/config/env'

import { ConfigService } from '@nestjs/config'
import { pino } from 'pino'
import { describe, expect, it } from 'vitest'

import { loggerOptions } from '@/core/config/logger'

function captureLogs() {
  const config = new ConfigService<AppConfig, true>({ LOG_LEVEL: 'warn' })
  const records: unknown[] = []
  const logger = pino(loggerOptions(config).pinoHttp, {
    write(line) {
      records.push(JSON.parse(line))
    },
  })

  return { logger, records }
}

describe('HTTP logger', () => {
  it('respects the log level and omits query strings, headers and bodies', () => {
    const { logger, records } = captureLogs()

    logger.info('below threshold')
    logger.warn({
      req: {
        body: { token: 'sensitive' },
        headers: { cookie: 'session' },
        id: 'req-1',
        method: 'GET',
        url: '/api/posts?search=private',
      },
      res: { headers: { 'set-cookie': 'session' }, statusCode: 400 },
    })

    expect(records).toHaveLength(1)
    expect(records[0]).toEqual(expect.objectContaining({
      req: { id: 'req-1', method: 'GET', url: '/api/posts' },
      res: { statusCode: 400 },
    }))
  })

  it('redacts sensitive fields and limits error details', () => {
    const { logger, records } = captureLogs()
    const err = Object.assign(new TypeError('Invalid input'), { token: 'secret' })

    logger.error({
      authorization: 'secret',
      cookie: 'secret',
      err,
      password: 'secret',
      token: 'secret',
    })

    logger.error({ err: { message: 'secret' } })

    expect(records[0]).toEqual(expect.objectContaining({
      authorization: '[Redacted]',
      cookie: '[Redacted]',
      err: { message: 'Invalid input', stack: err.stack, type: 'TypeError' },
      password: '[Redacted]',
      token: '[Redacted]',
    }))

    expect(records[1]).toMatchObject({ err: { type: 'UnknownError' } })
  })
})
