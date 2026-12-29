import type {
  IncrementSiteLikesRequest,
  SiteLikes,
  SiteStats,
  SiteViews,
} from '@chanyuxi/blog-contracts/site'

import { incrementSiteLikesRequestSchema } from '@chanyuxi/blog-contracts/site'
import { Body, Controller, Get, Inject, Post } from '@nestjs/common'

import { PerMinute, Public, PublicCache } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'

import { SiteStatsService } from './service'

@Controller('site')
@Public()
export class SiteStatsController {
  constructor(
    @Inject(SiteStatsService)
    private readonly siteStatsService: SiteStatsService,
  ) {}

  @PerMinute(30)
  @Post('likes')
  async incrementLikes(
    @Body(validate(incrementSiteLikesRequestSchema))
    body: IncrementSiteLikesRequest,
  ): Promise<SiteLikes> {
    const likes = await this.siteStatsService.incrementSiteLikes(body.increment)

    return { likes }
  }

  @Get('likes')
  @PublicCache()
  async likes(): Promise<SiteLikes> {
    return { likes: await this.siteStatsService.getSiteLikes() }
  }

  @Get('stats')
  @PublicCache()
  async summary(): Promise<SiteStats> {
    return this.siteStatsService.getStats()
  }

  @PerMinute(30)
  @Post('views')
  async visit(): Promise<SiteViews> {
    return { views: await this.siteStatsService.recordView() }
  }
}
