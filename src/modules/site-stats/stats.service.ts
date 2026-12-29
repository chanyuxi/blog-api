import type { SiteMetricsStorePort } from './metrics/metrics.store'
import type { SiteStatsRepositoryPort } from './stats.repository'
import type { SiteStats } from '@chanyuxi/blog-contracts/site'

import { Inject, Injectable } from '@nestjs/common'

import { SiteMetricsStore } from './metrics/metrics.store'
import { SiteStatsRepository } from './stats.repository'

@Injectable()
export class SiteStatsService {
  constructor(
    @Inject(SiteStatsRepository)
    private readonly repository: SiteStatsRepositoryPort,
    @Inject(SiteMetricsStore)
    private readonly metrics: SiteMetricsStorePort,
  ) {}

  async getSiteLikes(): Promise<number> {
    return this.metrics.getTotal('likes')
  }

  async getStats(): Promise<SiteStats> {
    const [views, likes, counters] = await Promise.all([
      this.metrics.getTotal('views'),
      this.metrics.getTotal('likes'),
      this.repository.getCounters(),
    ])

    return { ...counters, likes, views }
  }

  async incrementSiteLikes(increment: number): Promise<number> {
    return this.metrics.increment('likes', increment)
  }

  async recordView(): Promise<number> {
    return this.metrics.increment('views', 1)
  }
}
