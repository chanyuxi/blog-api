import type {
  DailyMetricRecord,
  SiteMetricsRepositoryPort,
  SiteStatsRepositoryPort,
} from '../interface'
import type { SiteMetric } from '../metrics/config'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'
import { SITE_COUNTER_NAMES } from '@/db/schema/app'

import { upsertDaily } from './sql/mutations'
import { selectCounters, selectMetricTotal } from './sql/queries'

@Injectable()
export class SiteStatsRepository
implements SiteMetricsRepositoryPort, SiteStatsRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  async addDaily(metric: SiteMetric, day: string, amount: number) {
    await upsertDaily(this.database, metric, day, amount)
  }

  async applyPending(metric: SiteMetric, records: DailyMetricRecord[]) {
    const positive = records.filter(record => record.amount > 0)

    if (positive.length === 0) {
      return
    }

    await this.database.transaction(async (tx) => {
      for (const record of positive) {
        await upsertDaily(tx, metric, record.day, record.amount)
      }
    })
  }

  async getCounters() {
    const rows = await selectCounters(this.database)
    const values = new Map(rows.map(row => [row.name, row.value]))

    return {
      posts: values.get(SITE_COUNTER_NAMES.PublishedPosts) ?? 0,
      users: values.get(SITE_COUNTER_NAMES.Users) ?? 0,
    }
  }

  async getTotal(metric: SiteMetric) {
    const [row] = await selectMetricTotal(this.database, metric)

    return Number(row?.total ?? 0)
  }
}
