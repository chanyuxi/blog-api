import type { SiteMetric } from '../../metrics/config'
import type { Database } from '@/db'

import { inArray, sql } from 'drizzle-orm'

import {
  SITE_COUNTER_NAMES,
  siteCounters,
  siteMetricsDaily,
} from '@/db/schema/app'

const metricColumns = {
  likes: siteMetricsDaily.likes,
  views: siteMetricsDaily.views,
} as const

export function selectCounters(db: Database) {
  return db
    .select({ name: siteCounters.name, value: siteCounters.value })
    .from(siteCounters)
    .where(
      inArray(siteCounters.name, [
        SITE_COUNTER_NAMES.PublishedPosts,
        SITE_COUNTER_NAMES.Users,
      ]),
    )
}

export function selectMetricTotal(db: Database, metric: SiteMetric) {
  return db
    .select({
      total: sql<string>`coalesce(sum(${metricColumns[metric]}), 0)::bigint`,
    })
    .from(siteMetricsDaily)
}
