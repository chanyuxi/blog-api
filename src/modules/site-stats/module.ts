import { Module } from '@nestjs/common'

import { SiteStatsController } from './controller'
import { SiteMetricsStore } from './metrics/store'
import { SiteStatsRepository } from './repository'
import { SiteStatsService } from './service'

@Module({
  controllers: [SiteStatsController],
  providers: [SiteStatsRepository, SiteMetricsStore, SiteStatsService],
})
export class SiteStatsModule {}
