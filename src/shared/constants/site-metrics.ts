export const SITE_METRICS = ['likes', 'views'] as const

export type SiteMetric = (typeof SITE_METRICS)[number]

// How often buffered anonymous counters snapshots are written from Redis to
// PostgreSQL. Losing at most one interval of vanity counters is acceptable.
export const SITE_METRICS_FLUSH_INTERVAL_MS = 60_000
