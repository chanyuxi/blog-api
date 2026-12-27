import type { AnyPgColumn } from 'drizzle-orm/pg-core'

import { MAX_COMMENT_BODY_LENGTH } from '@chanyuxi/blog-contracts/interactions'
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import { appSchema } from './app'
import { authUser } from './auth'
import { entries } from './entries'

// One-level discussion threads under content rows. Replies always reference a
// top-level comment through `parent_id`; deleting a comment cascades a soft
// delete to its replies so visible threads stay consistent.
export const entryComments = appSchema.table(
  'entry_comments',
  {
    authorId: uuid('author_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id').references((): AnyPgColumn => entryComments.id, {
      onDelete: 'cascade',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  table => [
    index('entry_comments_entry_root_idx')
      .on(table.entryId, table.createdAt, table.id)
      .where(sql`${table.deletedAt} is null and ${table.parentId} is null`),
    index('entry_comments_parent_idx')
      .on(table.parentId, table.createdAt, table.id)
      .where(sql`${table.deletedAt} is null`),
    index('entry_comments_author_idx').on(table.authorId),
    check(
      'entry_comments_body_length_check',
      sql`char_length(trim(${table.body})) between 1 and ${sql.raw(String(MAX_COMMENT_BODY_LENGTH))}`,
    ),
    check(
      'entry_comments_parent_check',
      sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`,
    ),
  ],
)

export type EntryComment = typeof entryComments.$inferSelect
