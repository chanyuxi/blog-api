import type { PostDetail, PostList, PostListQuery } from '@chanyuxi/blog-contracts/posts'

import {
  postDetailSchema,
  postIdSchema,
  postListQuerySchema,
  postListSchema,
} from '@chanyuxi/blog-contracts/posts'
import { Controller, Get, Inject, Param, Query, SerializeOptions } from '@nestjs/common'

import { PublicCache } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { Public } from '@/modules/auth/session/decorator'

import { PublicPostsService } from '../services/public'

@Controller('posts')
export class PublicPostsController {
  constructor(
    @Inject(PublicPostsService)
    private readonly publicPostsService: PublicPostsService,
  ) {}

  @Get()
  @Public()
  @PublicCache()
  @SerializeOptions({ schema: postListSchema })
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
  @SerializeOptions({ schema: postDetailSchema })
  async read(
    @Param('id', validate(postIdSchema)) id: string,
  ): Promise<PostDetail> {
    return this.publicPostsService.getPublic(id)
  }
}
