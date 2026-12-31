import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import { app } from './schema'

export const categories = app.table(
  'categories',
  {
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    description: text('description'),
    id: uuid('id').defaultRandom().primaryKey(),
    isActive: boolean('is_active').default(true).notNull(),
    name: text('name').notNull().unique(),
    position: smallint('position').default(0).notNull(),
    slug: text('slug').notNull().unique(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  table => [
    check('categories_position_check', sql`${table.position} >= 0`),
    check(
      'categories_name_check',
      sql`${table.name} <> '' and ${table.name} !~ '^[[:space:]]|[[:space:]]$'`,
    ),
    check(
      'categories_slug_check',
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
  ],
)
