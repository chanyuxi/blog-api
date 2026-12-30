import type { AppConfig } from '@/core/config/env'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Express } from 'express'

import { ConfigService } from '@nestjs/config'

import { requestContext } from '../http/request-context'
import { originGuard } from '../http/request-origin'

import { mountBetterAuth } from './auth-handler'
import { configureJsonBodyParsers } from './body-parsers'
import { configureCors, createAllowedOrigins } from './cors'
import { configureSecurity } from './security'

export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService)
  const http: Express = app.getHttpAdapter().getInstance()

  const origins = config.get('CORS_ORIGINS', { infer: true })
  const allowedOrigins = createAllowedOrigins(
    origins,
    config.get('BETTER_AUTH_URL', { infer: true }),
    config.get('BETTER_AUTH_SECONDARY_URL', { infer: true }),
  )

  app.setGlobalPrefix('api')
  configureSecurity(app, http, config.get('TRUST_PROXY', { infer: true }))

  http.use(requestContext)
  http.use(originGuard(allowedOrigins))
  configureCors(app, origins)

  // Better Auth needs the original request stream before JSON parsing.
  mountBetterAuth(app)
  configureJsonBodyParsers(http)
}
