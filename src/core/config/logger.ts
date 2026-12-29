import type { AppConfig } from './env'
import type { ConfigService } from '@nestjs/config'

export function loggerOptions(config: ConfigService<AppConfig, true>) {
  return {
    pinoHttp: {
      level: config.get('LOG_LEVEL', { infer: true }),
      redact: ['password', 'token', 'authorization', 'cookie'],
      serializers: {
        err: (error: unknown) => {
          if (!(error instanceof Error)) {
            return { type: 'UnknownError' }
          }

          return {
            message: error.message,
            stack: error.stack,
            type: error.name,
          }
        },
        req: (req: { id: string, method: string, url?: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url?.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({
          statusCode: res.statusCode,
        }),
      },
    },
  }
}
