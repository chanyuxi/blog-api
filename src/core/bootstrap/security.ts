import type { AppConfig } from '@/core/config/env'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Express } from 'express'

import helmet from 'helmet'

export function configureSecurity(
  app: NestExpressApplication,
  http: Express,
  trustProxy: AppConfig['TRUST_PROXY'],
) {
  app.set('trust proxy', trustProxy)
  http.use(helmet())
}
