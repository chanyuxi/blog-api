import { boolean, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { auth } from './schema'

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
