import {
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { auth } from './schema'
import { authUser } from './user'

export const authSession = auth.table(
  'session',
  {
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    id: uuid('id').defaultRandom().primaryKey(),

    ipAddress: text('ip_address'),
    token: text('token').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),

    userId: uuid('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },

  table => [
    uniqueIndex('auth_session_token_unique').on(table.token),
    index('auth_session_user_id_idx').on(table.userId),
  ],
)
