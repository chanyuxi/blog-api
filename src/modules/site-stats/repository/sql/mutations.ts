import type { SiteMetric } from '../../metrics/config'
import type { DatabaseExecutor } from '@/db'

import { sql } from 'drizzle-orm'

import { siteMetricsDaily } from '@/db/schema/app'

export async function upsertDaily(
  db: DatabaseExecutor,
  metric: SiteMetric,
  day: string,
  amount: number,
) {
  await db
    .insert(siteMetricsDaily)
    .values({
      day,
      likes: metric === 'likes' ? amount : 0,
      views: metric === 'views' ? amount : 0,
    })
    .onConflictDoUpdate({
      set:
        metric === 'likes'
          ? { likes: sql`${siteMetricsDaily.likes} + ${amount}` }
          : { views: sql`${siteMetricsDaily.views} + ${amount}` },
      target: siteMetricsDaily.day,
    })
}
