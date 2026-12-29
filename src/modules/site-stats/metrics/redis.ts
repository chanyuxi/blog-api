import type {
  DailyMetricRecord,
  SiteMetricsRepositoryPort,
} from '../interface'
import type { SiteMetric } from './config'
import type { RedisClientType } from 'redis'

import { Logger } from '@nestjs/common'

import { REDIS_KEY_PREFIX, redisCommand } from '@/infra/redis/command'

import {
  drainScript,
  incrementScript,
  restoreScript,
  seedTotalScript,
} from './scripts'

const METRICS_KEY_PREFIX = `${REDIS_KEY_PREFIX}metrics:`

export class RedisMetrics {
  constructor(
    private readonly redisClient: RedisClientType,
    private readonly siteStatsRepository: Pick<
      SiteMetricsRepositoryPort,
      'getTotal'
    >,
  ) {}

  async drain(metric: SiteMetric) {
    const entries = await redisCommand(this.redisClient).eval(drainScript, {
      keys: [pendingKey(metric)],
    })

    return parsePending(entries)
  }

  async getTotal(metric: SiteMetric): Promise<number> {
    const command = redisCommand(this.redisClient)
    const cached = await command.get(totalKey(metric))

    if (cached !== null) {
      return Number(cached)
    }

    const dbTotal = await this.siteStatsRepository.getTotal(metric)
    const seeded = await command.eval(seedTotalScript, {
      arguments: [String(dbTotal)],
      keys: [totalKey(metric), pendingKey(metric)],
    })

    return Number(seeded)
  }

  async increment(metric: SiteMetric, amount: number): Promise<number> {
    const command = redisCommand(this.redisClient)
    const exists = await command.exists(totalKey(metric))
    const dbTotal = exists === 0
      ? await this.siteStatsRepository.getTotal(metric)
      : 0
    const result = await command.eval(incrementScript, {
      arguments: [String(dbTotal), String(amount), utcDay()],
      keys: [totalKey(metric), pendingKey(metric)],
    })

    return Number(result)
  }

  async invalidateTotal(metric: SiteMetric) {
    await redisCommand(this.redisClient)
      .del(totalKey(metric))
      .catch(() => {})
  }

  async restore(metric: SiteMetric, records: DailyMetricRecord[]) {
    const args = records.flatMap(record => [record.day, String(record.amount)])

    try {
      await redisCommand(this.redisClient).eval(restoreScript, {
        arguments: args,
        keys: [pendingKey(metric)],
      })
    }
    catch {
      Logger.error(`Failed to restore ${metric} metrics`, 'SiteMetrics')
    }
  }
}

export function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10)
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

function totalKey(metric: SiteMetric) {
  return `${METRICS_KEY_PREFIX}total:${metric}`
}
