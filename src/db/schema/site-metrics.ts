import { sql } from 'drizzle-orm'
import { bigint, check, date, text, timestamp } from 'drizzle-orm/pg-core'

import { appSchema } from './app'

// Durable daily rollups for best-effort anonymous counters. High-frequency
// increments are buffered in Redis and flushed into these rows.
export const siteMetricsDaily = appSchema.table(
  'site_metrics_daily',
  {
    day: date('day').primaryKey(),
    likes: bigint('likes', { mode: 'number' }).default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    views: bigint('views', { mode: 'number' }).default(0).notNull(),
  },
  table => [
    check(
      'site_metrics_daily_likes_nonnegative_check',
      sql`${table.likes} >= 0`,
    ),
    check(
      'site_metrics_daily_views_nonnegative_check',
      sql`${table.views} >= 0`,
    ),
  ],
)

export const SITE_COUNTER_NAMES = {
  PublishedPosts: 'published_posts',
  Users: 'users',
} as const

export type SiteCounterName
  = (typeof SITE_COUNTER_NAMES)[keyof typeof SITE_COUNTER_NAMES]

// Read-mostly aggregate counters maintained by database triggers on the
// owning tables, so public stats never scan `entries` or `auth.user`.
export const siteCounters = appSchema.table(
  'site_counters',
  {
    name: text('name').primaryKey(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    value: bigint('value', { mode: 'number' }).default(0).notNull(),
  },
  table => [
    check('site_counters_value_nonnegative_check', sql`${table.value} >= 0`),
    check(
      'site_counters_name_check',
      sql`${table.name} in ('published_posts', 'users')`,
    ),
  ],
)

export type SiteCounter = typeof siteCounters.$inferSelect
export type SiteMetricsDaily = typeof siteMetricsDaily.$inferSelect
