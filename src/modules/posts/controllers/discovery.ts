import type { Category, HashtagListQuery, HashtagSuggestion } from '@chanyuxi/blog-contracts/posts'

import { categorySchema, hashtagListQuerySchema, hashtagSuggestionSchema } from '@chanyuxi/blog-contracts/posts'
import { Controller, Get, Inject, Query, SerializeOptions } from '@nestjs/common'

import { validate } from '@/core/http/pipe'
import { Public } from '@/modules/auth/session/decorator'

import { DiscoveryService } from '../services/discovery'

@Controller()
export class DiscoveryController {
  constructor(@Inject(DiscoveryService) private readonly discoveryService: DiscoveryService) {}

  @Get('categories')
  @Public()
  @SerializeOptions({ schema: categorySchema })
  categories(): Promise<Category[]> {
    return this.discoveryService.categories()
  }

  @Get('hashtags')
  @Public()
  @SerializeOptions({ schema: hashtagSuggestionSchema })
  hashtags(@Query(validate(hashtagListQuerySchema)) query: HashtagListQuery): Promise<HashtagSuggestion[]> {
    return this.discoveryService.hashtags(query)
  }
}
