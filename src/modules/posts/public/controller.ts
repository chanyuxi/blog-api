import type { PostDetail, PostList, PostListQuery } from '@chanyuxi/blog-contracts/posts'

import { postIdSchema, postListQuerySchema } from '@chanyuxi/blog-contracts/posts'
import { Controller, Get, Inject, Param, Query } from '@nestjs/common'

import { Public, PublicCache } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'

import { PublicPostsService } from './service'

@Controller('posts')
export class PublicPostsController {
  constructor(
    @Inject(PublicPostsService)
    private readonly publicPostsService: PublicPostsService,
  ) {}

  @Get()
  @Public()
  @PublicCache()
  async published(@Query(validate(postListQuerySchema)) page: PostListQuery): Promise<PostList> {
    return this.publicPostsService.listPublished(
      page.limit,
      page.cursor,
      page.search,
    )
  }

  @Get(':id')
  @Public()
  @PublicCache()
  async read(
    @Param('id', validate(postIdSchema)) id: string,
  ): Promise<PostDetail> {
    return this.publicPostsService.getPublic(id)
  }
}
