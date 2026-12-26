import console from 'node:console'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  console.error('DATABASE_URL is required to run migrations')
  process.exit(1)
}

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url))
const pool = new Pool({ connectionString, max: 1 })

try {
  await migrate(drizzle(pool), { migrationsFolder })
  console.log('Database migrations applied')
}
finally {
  await pool.end()
}
