import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { Pool } from 'pg'

import { drizzle } from 'drizzle-orm/node-postgres'

import { schema } from './drizzle-schema'

export type Database = NodePgDatabase<typeof schema>

export type DatabaseExecutor = Database | Transaction

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

export function createDatabase(pool: Pool): Database {
  return drizzle(pool, { schema })
}
