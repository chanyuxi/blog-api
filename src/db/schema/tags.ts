import { MAX_POST_TAG_LENGTH } from '@chanyuxi/blog-contracts/posts'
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

import { appSchema } from './app'
import { entries } from './entries'

export const tags = appSchema.table(
  'tags',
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
    uniqueIndex('tags_normalized_name_unique').on(table.normalizedName),
    index('tags_name_trgm_idx').using('gin', table.name.op('gin_trgm_ops')),
    check(
      'tags_name_length_check',
      sql`char_length(trim(${table.name})) between 1 and ${sql.raw(String(MAX_POST_TAG_LENGTH))}`,
    ),
    check(
      'tags_normalized_name_not_blank_check',
      sql`char_length(trim(${table.normalizedName})) > 0`,
    ),
  ],
)

export const entryTags = appSchema.table(
  'entry_tags',
  {
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    position: smallint('position').default(0).notNull(),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  table => [
    primaryKey({
      columns: [table.entryId, table.tagId],
      name: 'entry_tags_pk',
    }),
    index('entry_tags_tag_id_idx').on(table.tagId),
    check('entry_tags_position_nonnegative_check', sql`${table.position} >= 0`),
  ],
)

export type EntryTag = typeof entryTags.$inferSelect
export type Tag = typeof tags.$inferSelect
