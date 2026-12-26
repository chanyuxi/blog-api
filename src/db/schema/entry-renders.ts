import type { CompiledMarkdownNode } from '@chanyuxi/blog-contracts/markdown'

import { sql } from 'drizzle-orm'
import {
  check,
  integer,
  jsonb,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import { appSchema } from './app'
import { entries } from './entries'

// A rebuildable cache of compiled Markdown. Keeping it out of `entries` keeps
// content rows small and makes invalidation an explicit concern.
export const entryRenders = appSchema.table(
  'entry_renders',
  {
    compilerVersion: integer('compiler_version').notNull(),
    contentJson: jsonb('content_json')
      .$type<CompiledMarkdownNode[]>()
      .notNull(),
    entryId: uuid('entry_id')
      .primaryKey()
      .references(() => entries.id, { onDelete: 'cascade' }),
    renderedAt: timestamp('rendered_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    sourceHash: text('source_hash').notNull(),
  },
  table => [
    check(
      'entry_renders_compiler_version_positive_check',
      sql`${table.compilerVersion} >= 1`,
    ),
  ],
)

export type EntryRender = typeof entryRenders.$inferSelect
