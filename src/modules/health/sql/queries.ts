import type { Database } from '@/db'

import { sql } from 'drizzle-orm'

export async function pingDatabase(db: Database) {
  await db.execute(sql`SELECT 1`)
}
