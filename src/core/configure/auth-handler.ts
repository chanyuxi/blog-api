import type { BlogAuth } from '@/modules/auth/auth.factory'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Express } from 'express'

import { toNodeHandler } from 'better-auth/node'

import { BETTER_AUTH } from '@/modules/auth/auth.tokens'

export function mountBetterAuth(app: NestExpressApplication) {
  const http: Express = app.getHttpAdapter().getInstance()

  http.all('/api/auth/{*path}', toNodeHandler(app.get<BlogAuth>(BETTER_AUTH)))
}
