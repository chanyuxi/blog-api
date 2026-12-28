import process from 'node:process'

import { defineConfig } from 'drizzle-kit'

try {
  process.loadEnvFile('.env')
}
catch {
  /* Deployment jobs inject environment variables. */
}

export default defineConfig({
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  dialect: 'postgresql',
  out: './drizzle',
  schema: './src/db/schema/*/*.ts',
})
