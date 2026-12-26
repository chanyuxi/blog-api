import type {
  DailyMetricRecord,
  SiteMetricsRepositoryPort,
} from './site-stats.repository'
import type { SiteMetric } from '@/shared/constants/site-metrics'
import type { RedisClientType } from 'redis'

import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common'

import { REDIS_KEY_PREFIX, redisCommand } from '@/infra/redis'
import { REDIS } from '@/infra/redis.module'
import {
  SITE_METRICS,
  SITE_METRICS_FLUSH_INTERVAL_MS,
} from '@/shared/constants/site-metrics'

import { SiteStatsRepository } from './site-stats.repository'

const METRICS_KEY_PREFIX = `${REDIS_KEY_PREFIX}metrics:`

// Seeds a missing total from PostgreSQL plus any still-pending increments, so
// an evicted total key never loses increments waiting in the pending hash.
const incrementScript = `
local total = redis.call('GET', KEYS[1])
if not total then
  local pending = redis.call('HVALS', KEYS[2])
  local pendingTotal = 0
  for _, value in ipairs(pending) do
    pendingTotal = pendingTotal + tonumber(value)
  end
  total = tonumber(ARGV[1]) + pendingTotal
end
total = tonumber(total) + tonumber(ARGV[2])
redis.call('SET', KEYS[1], total)
redis.call('HINCRBY', KEYS[2], ARGV[3], ARGV[2])
return total
`

const seedTotalScript = `
local total = redis.call('GET', KEYS[1])
if not total then
  local pending = redis.call('HVALS', KEYS[2])
  local pendingTotal = 0
  for _, value in ipairs(pending) do
    pendingTotal = pendingTotal + tonumber(value)
  end
  total = tonumber(ARGV[1]) + pendingTotal
  redis.call('SET', KEYS[1], total)
end
return total
`

// Draining reads and deletes the pending hash atomically, so two replicas do
// not flush the same increment twice.
const drainScript = `
local entries = redis.call('HGETALL', KEYS[1])
if #entries > 0 then redis.call('DEL', KEYS[1]) end
return entries
`

const restoreScript = `
for index = 1, #ARGV, 2 do
  redis.call('HINCRBY', KEYS[1], ARGV[index], ARGV[index + 1])
end
return 1
`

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
  private timer: NodeJS.Timeout | undefined

  constructor(
    @Inject(SiteStatsRepository)
    private readonly repository: SiteMetricsRepositoryPort,
    @Inject(REDIS)
    private readonly redis: null | RedisClientType,
  ) {}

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
        return await this.getRedisTotal(this.redis, metric)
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
        return await this.incrementWithRedis(this.redis, metric, amount)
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
      await redisCommand(this.redis)
        .del(totalKey(metric))
        .catch(() => {})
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

  private async flushAll(client: RedisClientType) {
    for (const metric of SITE_METRICS) {
      try {
        await this.flushMetric(client, metric)
      }
      catch {
        Logger.error(`Failed to flush ${metric} metrics`, 'SiteMetrics')
      }
    }
  }

  private async flushMetric(client: RedisClientType, metric: SiteMetric) {
    const records = parsePending(
      await redisCommand(client).eval(drainScript, {
        keys: [pendingKey(metric)],
      }),
    )

    if (records.length === 0) {
      return
    }

    try {
      await this.repository.applyPending(metric, records)
    }
    catch (error) {
      // Put the drained increments back atomically so a later flush can
      // retry them without losing records midway through the restore.
      await restorePending(client, metric, records)

      throw error
    }
  }

  private async getRedisTotal(
    client: RedisClientType,
    metric: SiteMetric,
  ): Promise<number> {
    const command = redisCommand(client)
    const cached = await command.get(totalKey(metric))

    if (cached !== null) {
      return Number(cached)
    }

    const dbTotal = await this.repository.getTotal(metric)
    const seeded = await command.eval(seedTotalScript, {
      arguments: [String(dbTotal)],
      keys: [totalKey(metric), pendingKey(metric)],
    })

    return Number(seeded)
  }

  private async incrementWithRedis(
    client: RedisClientType,
    metric: SiteMetric,
    amount: number,
  ): Promise<number> {
    const command = redisCommand(client)
    const exists = await command.exists(totalKey(metric))
    const dbTotal = exists === 0 ? await this.repository.getTotal(metric) : 0
    const result = await command.eval(incrementScript, {
      arguments: [String(dbTotal), String(amount), utcDay()],
      keys: [totalKey(metric), pendingKey(metric)],
    })

    return Number(result)
  }
}

function parsePending(entries: unknown): DailyMetricRecord[] {
  if (!Array.isArray(entries)) {
    return []
  }

  const records: DailyMetricRecord[] = []

  for (let index = 0; index + 1 < entries.length; index += 2) {
    const day = String(entries[index])
    const amount = Number(entries[index + 1])

    if (
      /^\d{4}-\d{2}-\d{2}$/.test(day)
      && Number.isFinite(amount)
      && amount > 0
    ) {
      records.push({ amount, day })
    }
  }

  return records
}

function pendingKey(metric: SiteMetric) {
  return `${METRICS_KEY_PREFIX}pending:${metric}`
}

async function restorePending(
  client: RedisClientType,
  metric: SiteMetric,
  records: DailyMetricRecord[],
) {
  const args = records.flatMap(record => [record.day, String(record.amount)])

  try {
    await redisCommand(client).eval(restoreScript, {
      arguments: args,
      keys: [pendingKey(metric)],
    })
  }
  catch {
    Logger.error(`Failed to restore ${metric} metrics`, 'SiteMetrics')
  }
}

function totalKey(metric: SiteMetric) {
  return `${METRICS_KEY_PREFIX}total:${metric}`
}

function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10)
}
