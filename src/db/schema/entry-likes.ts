import { index, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core'

import { appSchema } from './app'
import { authUser } from './auth'
import { entries } from './entries'

// Per-user likes for content rows. Real foreign keys replace the old
// polymorphic string target, so deletes cascade and integrity is enforced.
export const entryLikes = appSchema.table(
  'entry_likes',
  {
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },
  table => [
    primaryKey({
      columns: [table.userId, table.entryId],
      name: 'entry_likes_pk',
    }),
    index('entry_likes_entry_id_idx').on(table.entryId),
  ],
)

export type EntryLike = typeof entryLikes.$inferSelect
