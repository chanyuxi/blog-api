import { sql } from 'drizzle-orm'
import { check, integer, timestamp, uuid } from 'drizzle-orm/pg-core'

import { appSchema } from './app'
import { authUser } from './auth'

// Per-author entry quota counters. Locking this single row avoids counting all
// entries and avoids locking the profile row during content writes.
export const authorQuotas = appSchema.table(
  'author_quotas',
  {
    entryCount: integer('entry_count').default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    userId: uuid('user_id')
      .primaryKey()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },
  table => [
    check(
      'author_quotas_count_nonnegative_check',
      sql`${table.entryCount} >= 0`,
    ),
  ],
)

export type AuthorQuota = typeof authorQuotas.$inferSelect
