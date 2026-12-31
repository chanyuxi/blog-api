// TODO: 移动到 src\db\schema\app\shared\boosts.ts ?
import type { ExtraConfigColumn } from 'drizzle-orm/pg-core'

import { MAX_BOOST_BODY_LENGTH } from '@chanyuxi/blog-contracts/interactions'
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { authUser } from '../auth'

export function boostColumns() {
  return {
    authorId: uuid('author_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    id: uuid('id').defaultRandom().primaryKey(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  }
}

export function boostConstraints(
  name: string,
  target: ExtraConfigColumn,
  table: Record<'authorId' | 'body' | 'createdAt' | 'id', ExtraConfigColumn>,
) {
  return [
    uniqueIndex(`${name}_target_author_unique`).on(target, table.authorId),
    index(`${name}_target_created_idx`).on(
      target,
      table.createdAt.desc(),
      table.id.desc(),
    ),
    index(`${name}_author_idx`).on(table.authorId),
    check(
      `${name}_body_check`,
      sql`
      char_length(${table.body}) between 1 and ${sql.raw(String(MAX_BOOST_BODY_LENGTH))}
      and ${table.body} !~ '[[:cntrl:]\\u007f-\\u009f\\u2028\\u2029]'
      and ${table.body} ~ '[^[:space:]\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000\\ufeff]'
    `,
    ),
  ]
}
