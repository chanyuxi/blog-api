import { POST_STATUSES } from '@chanyuxi/blog-contracts/posts'
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import { authUser } from '../auth'

import { categories } from './categories'
import { app } from './schema'

export const entryKind = app.enum('entry_kind', ['post'])
export const entryStatus = app.enum('entry_status', POST_STATUSES)

export const entries = app.table(
  'entries',
  {
    // Content ownership follows the account, independently of profile setup.
    authorId: uuid('author_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),

    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'restrict',
    }),

    // Markdown is the canonical source. Compiled HAST lives in `entry_renders`.
    contentMd: text('content_md').default('').notNull(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    description: text('description'),
    id: uuid('id').defaultRandom().primaryKey(),
    kind: entryKind('kind').default('post').notNull(),

    lastEditedBy: uuid('last_edited_by').references(() => authUser.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    status: entryStatus('status').default('draft').notNull(),
    title: text('title').notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    version: integer('version').default(1).notNull(),
  },
  table => [
    check(
      'entries_published_category_check',
      sql`${table.kind} <> 'post' or ${table.status} <> 'published' or ${table.categoryId} is not null`,
    ),
    index('entries_category_published_idx')
      .on(
        table.categoryId,
        table.publishedAt.desc(),
        table.createdAt.desc(),
        table.id.desc(),
      )
      .where(
        sql`${table.kind} = 'post' and ${table.status} = 'published' and ${table.deletedAt} is null`,
      ),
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
      'entries_published_at_check',
      sql`${table.status} <> 'published' or ${table.publishedAt} is not null`,
    ),
  ],
)

export type Entry = typeof entries.$inferSelect
export type Post = Entry
