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

import { authUser } from '../auth'

import { entries } from './entries'
import { app } from './schema'

// Replies share a root for pagination and point to their direct target separately.
export const entryComments = app.table(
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
    replyToId: uuid('reply_to_id').references((): AnyPgColumn => entryComments.id, {
      onDelete: 'set null',
    }),
    rootId: uuid('root_id').references((): AnyPgColumn => entryComments.id, {
      onDelete: 'cascade',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  table => [
    index('entry_comments_entry_root_idx')
      .on(table.entryId, table.createdAt, table.id)
      .where(sql`${table.deletedAt} is null and ${table.rootId} is null`),
    index('entry_comments_replies_idx')
      .on(table.rootId, table.createdAt, table.id)
      .where(sql`${table.deletedAt} is null and ${table.rootId} is not null`),
    index('entry_comments_reply_to_idx')
      .on(table.replyToId)
      .where(sql`${table.replyToId} is not null`),
    index('entry_comments_author_idx').on(table.authorId),
    check(
      'entry_comments_body_length_check',
      sql`char_length(trim(${table.body})) between 1 and ${sql.raw(String(MAX_COMMENT_BODY_LENGTH))}`,
    ),
    check(
      'entry_comments_root_check',
      sql`${table.rootId} is null or ${table.rootId} <> ${table.id}`,
    ),
    check(
      'entry_comments_reply_to_check',
      sql`${table.replyToId} is null or (${table.rootId} is not null and ${table.replyToId} <> ${table.id})`,
    ),
  ],
)

export type EntryComment = typeof entryComments.$inferSelect
