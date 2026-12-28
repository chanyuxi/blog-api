import { index, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { auth } from './schema'

export const authVerification = auth.table(
  'verification',
  {
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    id: uuid('id').defaultRandom().primaryKey(),

    identifier: text('identifier').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    value: text('value').notNull(),
  },

  table => [index('auth_verification_identifier_idx').on(table.identifier)],
)
