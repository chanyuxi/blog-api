import type {
  IncrementSiteLikesRequest,
  SiteLikes,
  SiteStats,
  SiteViews,
} from '@chanyuxi/blog-contracts/site'

import { incrementSiteLikesRequestSchema } from '@chanyuxi/blog-contracts/site'
import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common'

import { PerMinute, Public, PublicCache } from '@/core/http/decorators'
import { validate } from '@/core/http/validation.pipe'

import { SiteStatsService } from './stats.service'

@Controller('site')
@Public()
export class SiteStatsController {
  constructor(
    @Inject(SiteStatsService) private readonly stats: SiteStatsService,
  ) {}

  @HttpCode(200)
  @PerMinute(30)
  @Post('likes')
  async incrementLikes(
    @Body(validate(incrementSiteLikesRequestSchema))
    body: IncrementSiteLikesRequest,
  ): Promise<SiteLikes> {
    return { likes: await this.stats.incrementSiteLikes(body.increment) }
  }

  @Get('likes')
  @PublicCache()
  async likes(): Promise<SiteLikes> {
    return { likes: await this.stats.getSiteLikes() }
  }

  @Get('stats')
  @PublicCache()
  async summary(): Promise<SiteStats> {
    return this.stats.getStats()
  }

  @HttpCode(200)
  @PerMinute(30)
  @Post('views')
  async visit(): Promise<SiteViews> {
    return { views: await this.stats.recordView() }
  }
}
