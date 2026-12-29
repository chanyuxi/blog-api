import 'reflect-metadata'

import type { AppConfig } from '@/core/config/env'
import type { NestExpressApplication } from '@nestjs/platform-express'

import process from 'node:process'

import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'

import { configureApp } from '@/core/bootstrap/configure-app'

import { AppModule } from './app.module'

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    bufferLogs: true,
  })

  app.useLogger(app.get(Logger))
  app.enableShutdownHooks()

  configureApp(app)

  const config = app.get<ConfigService<AppConfig, true>>(ConfigService)

  await app.listen(
    config.get('PORT', { infer: true }),
    config.get('HOST', { infer: true }),
  )
}

bootstrap().catch((error: unknown) => {
  console.error('Application startup failed', error)
  process.exit(1)
})
