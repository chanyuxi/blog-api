export const SITE_METRICS = ['likes', 'views'] as const

export type SiteMetric = (typeof SITE_METRICS)[number]

// Flush buffered daily counters from Redis to PostgreSQL once a minute.
export const SITE_METRICS_FLUSH_INTERVAL_MS = 60_000
