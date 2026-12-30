import type { NestExpressApplication } from '@nestjs/platform-express'

export function configureCors(
  app: NestExpressApplication,
  origins: string[],
) {
  app.enableCors({
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    origin: origins,
  })
}

export function createAllowedOrigins(
  origins: readonly string[],
  betterAuthUrl: string,
  secondaryUrl?: string,
): ReadonlySet<string> {
  const allowed = new Set([...origins, betterAuthUrl])

  if (secondaryUrl) {
    allowed.add(secondaryUrl)
  }

  return allowed
}
