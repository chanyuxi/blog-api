import type { SiteMetric } from './metrics/config'

export interface DailyMetricRecord {
  amount: number
  day: string
}

export interface SiteMetricsRepositoryPort {
  /** Add a single increment to the metric for the given UTC day. */
  addDaily: (metric: SiteMetric, day: string, amount: number) => Promise<void>

  /** Commit positive daily increments from one snapshot atomically. */
  applyPending: (
    metric: SiteMetric,
    records: DailyMetricRecord[],
  ) => Promise<void>

  /** Sum persisted daily values, excluding pending Redis increments. */
  getTotal: (metric: SiteMetric) => Promise<number>
}

export interface SiteMetricsStorePort {
  /** Read the live total, falling back to PostgreSQL if Redis fails. */
  getTotal: (metric: SiteMetric) => Promise<number>

  /** Buffer in Redis or persist directly and return the new total. */
  increment: (metric: SiteMetric, amount: number) => Promise<number>
}

export interface SiteStatsCounters {
  posts: number
  users: number
}

export interface SiteStatsRepositoryPort {
  /** Read published post and user counts, defaulting to zero. */
  getCounters: () => Promise<SiteStatsCounters>
}
