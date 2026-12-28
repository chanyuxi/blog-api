import type { BlogDatabase } from '@/db/index'
import type { SiteMetric } from '@/shared/constants/site-metrics'

import { Inject, Injectable } from '@nestjs/common'
import { inArray, sql } from 'drizzle-orm'

import { DATABASE } from '@/db/database.module'
import {
  SITE_COUNTER_NAMES,
  siteCounters,
  siteMetricsDaily,
} from '@/db/schema/app'

export interface DailyMetricRecord {
  amount: number
  day: string
}

export interface SiteMetricsRepositoryPort {
  addDaily: (metric: SiteMetric, day: string, amount: number) => Promise<void>
  applyPending: (
    metric: SiteMetric,
    records: DailyMetricRecord[],
  ) => Promise<void>
  getTotal: (metric: SiteMetric) => Promise<number>
}

export interface SiteStatsCounters {
  posts: number
  users: number
}

export interface SiteStatsRepositoryPort {
  getCounters: () => Promise<SiteStatsCounters>
}

type DatabaseExecutor = BlogDatabase | Transaction
type Transaction = Parameters<Parameters<BlogDatabase['transaction']>[0]>[0]

const metricColumns = {
  likes: siteMetricsDaily.likes,
  views: siteMetricsDaily.views,
} as const

// One persistence boundary for the whole site-stats context: derived content
// totals (`site_counters`) and daily engagement counters (`site_metrics_daily`).
@Injectable()
export class SiteStatsRepository
implements SiteMetricsRepositoryPort, SiteStatsRepositoryPort {
  constructor(@Inject(DATABASE) private readonly db: BlogDatabase) {}

  async addDaily(metric: SiteMetric, day: string, amount: number) {
    await upsertDaily(this.db, metric, day, amount)
  }

  async applyPending(metric: SiteMetric, records: DailyMetricRecord[]) {
    const positive = records.filter(record => record.amount > 0)

    if (positive.length === 0) {
      return
    }

    await this.db.transaction(async (tx) => {
      for (const record of positive) {
        await upsertDaily(tx, metric, record.day, record.amount)
      }
    })
  }

  async getCounters() {
    const rows = await this.db
      .select({ name: siteCounters.name, value: siteCounters.value })
      .from(siteCounters)
      .where(
        inArray(siteCounters.name, [
          SITE_COUNTER_NAMES.PublishedPosts,
          SITE_COUNTER_NAMES.Users,
        ]),
      )
    const values = new Map(rows.map(row => [row.name, row.value]))

    return {
      posts: values.get(SITE_COUNTER_NAMES.PublishedPosts) ?? 0,
      users: values.get(SITE_COUNTER_NAMES.Users) ?? 0,
    }
  }

  async getTotal(metric: SiteMetric) {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${metricColumns[metric]}), 0)::bigint`,
      })
      .from(siteMetricsDaily)

    return Number(row?.total ?? 0)
  }
}

async function upsertDaily(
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
