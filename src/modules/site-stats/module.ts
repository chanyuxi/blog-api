import { Module } from '@nestjs/common'

import { SiteStatsController } from './controllers/stats'
import { SiteMetricsStore } from './metrics/store'
import { SiteStatsRepository } from './repository/repository'
import { SiteStatsService } from './services/stats'

@Module({
  controllers: [SiteStatsController],
  providers: [SiteStatsRepository, SiteMetricsStore, SiteStatsService],
})
export class SiteStatsModule {}
