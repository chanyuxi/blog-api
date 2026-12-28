import {
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { auth } from './schema'
import { authUser } from './user'

export const authAccount = auth.table(
  'account',
  {
    accessToken: text('access_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', {
      withTimezone: true,
    }),

    accountId: text('account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    id: uuid('id').defaultRandom().primaryKey(),

    idToken: text('id_token'),
    password: text('password'),
    providerId: text('provider_id').notNull(),

    refreshToken: text('refresh_token'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', {
      withTimezone: true,
    }),
    scope: text('scope'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),

    userId: uuid('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },

  table => [
    uniqueIndex('auth_account_provider_account_unique').on(
      table.providerId,
      table.accountId,
    ),
    index('auth_account_user_id_idx').on(table.userId),
  ],
)
