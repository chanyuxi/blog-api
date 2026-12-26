import { POST_STATUSES } from '@chanyuxi/blog-contracts/posts'
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { DEFAULT_ENTRY_KIND, ENTRY_KINDS } from '@/shared/constants/entries'

import { appSchema } from './app'
import { authUser } from './auth'

export const entryKind = appSchema.enum('entry_kind', ENTRY_KINDS)
export const entryStatus = appSchema.enum('entry_status', POST_STATUSES)

export const entries = appSchema.table(
  'entries',
  {
    // Content rows are owned by auth identities directly; profiles are optional
    // presentation data and must never be required for content to exist.
    authorId: uuid('author_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),

    // Markdown is the canonical source. Compiled HAST lives in `entry_renders`.
    contentMd: text('content_md').default('').notNull(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    description: text('description'),
    id: uuid('id').defaultRandom().primaryKey(),
    kind: entryKind('kind').default(DEFAULT_ENTRY_KIND).notNull(),

    lastEditedBy: uuid('last_edited_by').references(() => authUser.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    slug: text('slug').notNull(),
    status: entryStatus('status').default('draft').notNull(),
    title: text('title').notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    version: integer('version').default(1).notNull(),
  },
  table => [
    uniqueIndex('entries_slug_unique')
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
    index('entries_published_idx')
      .on(
        table.kind,
        table.publishedAt.desc(),
        table.createdAt.desc(),
        table.id.desc(),
      )
      .where(sql`${table.status} = 'published' and ${table.deletedAt} is null`),
    index('entries_author_updated_idx')
      .on(table.authorId, table.updatedAt.desc(), table.id.desc())
      .where(sql`${table.deletedAt} is null`),
    index('entries_title_trgm_idx').using(
      'gin',
      table.title.op('gin_trgm_ops'),
    ),
    index('entries_description_trgm_idx').using(
      'gin',
      table.description.op('gin_trgm_ops'),
    ),
    check('entries_version_positive_check', sql`${table.version} >= 1`),
    check(
      'entries_title_not_blank_check',
      sql`char_length(trim(${table.title})) > 0`,
    ),
    check(
      'entries_slug_not_blank_check',
      sql`char_length(trim(${table.slug})) > 0`,
    ),
    check(
      'entries_published_at_check',
      sql`${table.status} <> 'published' or ${table.publishedAt} is not null`,
    ),
  ],
)

export type Entry = typeof entries.$inferSelect
export type Post = Entry
