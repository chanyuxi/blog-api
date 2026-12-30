import type {
  IncrementSiteLikesRequest,
  SiteLikes,
  SiteStats,
  SiteViews,
} from '@chanyuxi/blog-contracts/site'

import {
  incrementSiteLikesRequestSchema,
  siteLikesSchema,
  siteStatsSchema,
  siteViewsSchema,
} from '@chanyuxi/blog-contracts/site'
import { Body, Controller, Get, Inject, Post, SerializeOptions } from '@nestjs/common'

import { PerMinute, PublicCache } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { Public } from '@/modules/auth/session/decorator'

import { SiteStatsService } from '../services/stats'

@Controller('site')
@Public()
export class SiteStatsController {
  constructor(
    @Inject(SiteStatsService)
    private readonly siteStatsService: SiteStatsService,
  ) {}

  @PerMinute(30)
  @Post('likes')
  @SerializeOptions({ schema: siteLikesSchema })
  async incrementLikes(
    @Body(validate(incrementSiteLikesRequestSchema))
    body: IncrementSiteLikesRequest,
  ): Promise<SiteLikes> {
    const likes = await this.siteStatsService.incrementSiteLikes(body.increment)

    return { likes }
  }

  @Get('likes')
  @PublicCache()
  @SerializeOptions({ schema: siteLikesSchema })
  async likes(): Promise<SiteLikes> {
    return { likes: await this.siteStatsService.getSiteLikes() }
  }

  @Get('stats')
  @PublicCache()
  @SerializeOptions({ schema: siteStatsSchema })
  async summary(): Promise<SiteStats> {
    return this.siteStatsService.getStats()
  }

  @PerMinute(30)
  @Post('views')
  @SerializeOptions({ schema: siteViewsSchema })
  async visit(): Promise<SiteViews> {
    return { views: await this.siteStatsService.recordView() }
  }
}
