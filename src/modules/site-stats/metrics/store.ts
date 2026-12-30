import type { SiteMetricsRepositoryPort, SiteMetricsStorePort } from '../interface'
import type { SiteMetric } from './config'
import type { RedisClientType } from 'redis'

import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common'

import { REDIS_CLIENT_TOKEN } from '@/infra/redis/module'

import { SiteStatsRepository } from '../repository/repository'

import {
  SITE_METRICS,
  SITE_METRICS_FLUSH_INTERVAL_MS,
} from './config'
import { RedisMetrics, utcDay } from './redis'

// Internal buffered store for the site-stats module: Redis holds live totals
// and pending daily increments, while PostgreSQL keeps flushed rollups.
@Injectable()
export class SiteMetricsStore
implements OnApplicationShutdown, OnModuleInit, SiteMetricsStorePort {
  private flushInFlight: Promise<void> | undefined
  private readonly redisMetrics: null | RedisMetrics
  private timer: NodeJS.Timeout | undefined

  constructor(
    @Inject(SiteStatsRepository)
    private readonly siteStatsRepository: SiteMetricsRepositoryPort,
    @Inject(REDIS_CLIENT_TOKEN)
    redisClient: null | RedisClientType,
  ) {
    this.redisMetrics = redisClient
      && new RedisMetrics(redisClient, siteStatsRepository)
  }

  async flush() {
    if (this.redisMetrics === null) {
      return
    }

    if (this.flushInFlight !== undefined) {
      return this.flushInFlight
    }

    const run = this.flushAll(this.redisMetrics)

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
    if (this.redisMetrics !== null) {
      try {
        return await this.redisMetrics.getTotal(metric)
      }
      catch {
        Logger.warn(
          'Redis metrics read failed; falling back to PostgreSQL',
          'SiteMetrics',
        )
      }
    }

    return this.siteStatsRepository.getTotal(metric)
  }

  async increment(metric: SiteMetric, amount: number) {
    if (this.redisMetrics !== null) {
      try {
        return await this.redisMetrics.increment(metric, amount)
      }
      catch {
        Logger.warn(
          'Redis metrics write failed; falling back to PostgreSQL',
          'SiteMetrics',
        )
      }
    }

    const day = utcDay()

    await this.siteStatsRepository.addDaily(metric, day, amount)

    const total = await this.siteStatsRepository.getTotal(metric)

    if (this.redisMetrics !== null) {
      // Drop the cached total so the next Redis read reseeds from PostgreSQL
      // plus the still-pending increments instead of serving a stale value.
      await this.redisMetrics.invalidateTotal(metric)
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
    if (this.redisMetrics === null) {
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
      await this.siteStatsRepository.applyPending(metric, records)
    }
    catch (error) {
      // Put the drained increments back atomically so a later flush can
      // retry them without losing records midway through the restore.
      await client.restore(metric, records)

      throw error
    }
  }
}
