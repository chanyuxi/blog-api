import type { Auth } from '@/modules/auth/factory'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Express } from 'express'

import { toNodeHandler } from 'better-auth/node'

import { BETTER_AUTH_TOKEN } from '@/modules/auth/tokens'

export function mountBetterAuth(app: NestExpressApplication) {
  const http: Express = app.getHttpAdapter().getInstance()

  http.all('/api/auth/{*path}', toNodeHandler(app.get<Auth>(BETTER_AUTH_TOKEN)))
}
