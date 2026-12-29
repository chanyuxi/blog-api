import type { SiteMetricsRepositoryPort } from '../stats.repository'
import type { SiteMetric } from './config'
import type { RedisClientType } from 'redis'

import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common'

import { REDIS } from '@/infra/redis/redis.module'

import { SiteStatsRepository } from '../stats.repository'

import {
  SITE_METRICS,
  SITE_METRICS_FLUSH_INTERVAL_MS,
} from './config'
import { RedisMetrics, utcDay } from './redis'

export interface SiteMetricsStorePort {
  getTotal: (metric: SiteMetric) => Promise<number>
  increment: (metric: SiteMetric, amount: number) => Promise<number>
}

// Internal buffered store for the site-stats module: Redis holds live totals
// and pending daily increments, while PostgreSQL keeps flushed rollups.
@Injectable()
export class SiteMetricsStore
implements OnApplicationShutdown, OnModuleInit, SiteMetricsStorePort {
  private flushInFlight: Promise<void> | undefined
  private readonly redis: null | RedisMetrics
  private timer: NodeJS.Timeout | undefined

  constructor(
    @Inject(SiteStatsRepository)
    private readonly repository: SiteMetricsRepositoryPort,
    @Inject(REDIS)
    redis: null | RedisClientType,
  ) {
    this.redis = redis && new RedisMetrics(redis, repository)
  }

  async flush() {
    if (this.redis === null) {
      return
    }

    if (this.flushInFlight !== undefined) {
      return this.flushInFlight
    }

    const run = this.flushAll(this.redis)

    this.flushInFlight = run

    try {
      await run
    }
    finally {
      if (this.flushInFlight === run) {
        this.flushInFlight = undefined
      }
    }
  }

  async getTotal(metric: SiteMetric) {
    if (this.redis !== null) {
      try {
        return await this.redis.getTotal(metric)
      }
      catch {
        Logger.warn(
          'Redis metrics read failed; falling back to PostgreSQL',
          'SiteMetrics',
        )
      }
    }

    return this.repository.getTotal(metric)
  }

  async increment(metric: SiteMetric, amount: number) {
    if (this.redis !== null) {
      try {
        return await this.redis.increment(metric, amount)
      }
      catch {
        Logger.warn(
          'Redis metrics write failed; falling back to PostgreSQL',
          'SiteMetrics',
        )
      }
    }

    const day = utcDay()

    await this.repository.addDaily(metric, day, amount)

    const total = await this.repository.getTotal(metric)

    if (this.redis !== null) {
      // Drop the cached total so the next Redis read reseeds from PostgreSQL
      // plus the still-pending increments instead of serving a stale value.
      await this.redis.invalidateTotal(metric)
    }

    return total
  }

  async onApplicationShutdown() {
    if (this.timer !== undefined) {
      clearInterval(this.timer)
      this.timer = undefined
    }

    await this.flush()
  }

  onModuleInit() {
    if (this.redis === null) {
      return
    }

    // Pending counters live in Redis; flush snapshots into daily rollups.
    this.timer = setInterval(() => {
      void this.flush()
    }, SITE_METRICS_FLUSH_INTERVAL_MS)
    this.timer.unref()
  }

  private async flushAll(client: RedisMetrics) {
    for (const metric of SITE_METRICS) {
      try {
        await this.flushMetric(client, metric)
      }
      catch {
        Logger.error(`Failed to flush ${metric} metrics`, 'SiteMetrics')
      }
    }
  }

  private async flushMetric(client: RedisMetrics, metric: SiteMetric) {
    const records = await client.drain(metric)

    if (records.length === 0) {
      return
    }

    try {
      await this.repository.applyPending(metric, records)
    }
    catch (error) {
      // Put the drained increments back atomically so a later flush can
      // retry them without losing records midway through the restore.
      await client.restore(metric, records)

      throw error
    }
  }
}
