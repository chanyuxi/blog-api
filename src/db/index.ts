import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { Pool } from 'pg'

import { drizzle } from 'drizzle-orm/node-postgres'

import { schema } from './drizzle-schema'

export type BlogDatabase = NodePgDatabase<typeof schema>

export function createDatabase(pool: Pool): BlogDatabase {
  return drizzle(pool, { schema })
}
