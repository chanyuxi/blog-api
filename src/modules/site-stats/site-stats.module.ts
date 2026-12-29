import { Module } from '@nestjs/common'

import { SiteMetricsStore } from './metrics/metrics.store'
import { SiteStatsController } from './stats.controller'
import { SiteStatsRepository } from './stats.repository'
import { SiteStatsService } from './stats.service'

@Module({
  controllers: [SiteStatsController],
  providers: [SiteStatsRepository, SiteMetricsStore, SiteStatsService],
})
export class SiteStatsModule {}
