import type { SiteMetricsStorePort, SiteStatsRepositoryPort } from '../interface'
import type { SiteStats } from '@chanyuxi/blog-contracts/site'

import { Inject, Injectable } from '@nestjs/common'

import { SiteMetricsStore } from '../metrics/store'
import { SiteStatsRepository } from '../repository/repository'

@Injectable()
export class SiteStatsService {
  constructor(
    @Inject(SiteStatsRepository)
    private readonly siteStatsRepository: SiteStatsRepositoryPort,
    @Inject(SiteMetricsStore)
    private readonly siteMetricsStore: SiteMetricsStorePort,
  ) {}

  async getSiteLikes(): Promise<number> {
    return this.siteMetricsStore.getTotal('likes')
  }

  async getStats(): Promise<SiteStats> {
    const [views, likes, counters] = await Promise.all([
      this.siteMetricsStore.getTotal('views'),
      this.siteMetricsStore.getTotal('likes'),
      this.siteStatsRepository.getCounters(),
    ])

    return { ...counters, likes, views }
  }

  async incrementSiteLikes(increment: number): Promise<number> {
    return this.siteMetricsStore.increment('likes', increment)
  }

  async recordView(): Promise<number> {
    return this.siteMetricsStore.increment('views', 1)
  }
}
