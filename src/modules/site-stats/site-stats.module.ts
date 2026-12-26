import { Module } from '@nestjs/common'

import { SiteMetricsStore } from './site-metrics.store'
import { SiteStatsController } from './site-stats.controller'
import { SiteStatsRepository } from './site-stats.repository'
import { SiteStatsService } from './site-stats.service'

@Module({
  controllers: [SiteStatsController],
  providers: [SiteStatsRepository, SiteMetricsStore, SiteStatsService],
})
export class SiteStatsModule {}
