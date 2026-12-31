import { MAX_POST_HASHTAG_LENGTH } from '@chanyuxi/blog-contracts/posts'
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { entries } from './entries'
import { app } from './schema'

export const hashtags = app.table(
  'hashtags',
  {
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    normalizedName: text('normalized_name').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  table => [
    uniqueIndex('hashtags_normalized_name_unique').on(table.normalizedName),
    index('hashtags_name_trgm_idx').using('gin', table.name.op('gin_trgm_ops')),
    check(
      'hashtags_name_length_check',
      sql`char_length(${table.name}) between 1 and ${sql.raw(String(MAX_POST_HASHTAG_LENGTH))}`,
    ),
    check('hashtags_name_check', sql`${table.name} !~ '^[#[:space:]]|[[:space:]]$|[[:cntrl:]\\u2028\\u2029]'`),
    check(
      'hashtags_normalized_name_not_blank_check',
      sql`char_length(trim(${table.normalizedName})) > 0`,
    ),
  ],
)

export const entryHashtags = app.table(
  'entry_hashtags',
  {
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    hashtagId: uuid('hashtag_id')
      .notNull()
      .references(() => hashtags.id, { onDelete: 'cascade' }),
    position: smallint('position').default(0).notNull(),
  },
  table => [
    primaryKey({
      columns: [table.entryId, table.hashtagId],
      name: 'entry_hashtags_pk',
    }),
    index('entry_hashtags_hashtag_id_idx').on(table.hashtagId),
    check('entry_hashtags_position_nonnegative_check', sql`${table.position} >= 0`),
  ],
)

export type EntryHashtag = typeof entryHashtags.$inferSelect
export type Hashtag = typeof hashtags.$inferSelect
