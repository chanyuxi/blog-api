import {
  boolean,
  index,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

export const auth = pgSchema('auth')

export const authUser = auth.table(
  'user',
  {
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    email: text('email').notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    id: uuid('id').defaultRandom().primaryKey(),
    image: text('image'),
    name: text('name').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },

  table => [uniqueIndex('auth_user_email_unique').on(table.email)],
)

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

export const authSchema = {
  account: authAccount,
  session: authSession,
  user: authUser,
  verification: authVerification,
}
