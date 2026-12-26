import type { PostDetail, PostList, PostListQuery } from '@chanyuxi/blog-contracts/posts'

import {
  PostErrorCode,
  postListQuerySchema,
  postSlugSchema,
} from '@chanyuxi/blog-contracts/posts'
import { Controller, Get, Inject, Param, Query } from '@nestjs/common'

import { validate } from '@/core/http'
import { Public, PublicCache } from '@/core/metadata'

import { PostsService } from './posts.service'

const pagePipe = validate(postListQuerySchema, PostErrorCode.InvalidRequest)

@Controller('posts')
export class PostsController {
  constructor(@Inject(PostsService) private readonly posts: PostsService) {}

  @Get()
  @Public()
  @PublicCache()
  async published(@Query(pagePipe) page: PostListQuery): Promise<PostList> {
    return {
      items: await this.posts.listPublished(
        page.limit,
        page.offset,
        page.search,
      ),
    }
  }

  @Get(':slug')
  @Public()
  @PublicCache()
  async read(
    @Param('slug', validate(postSlugSchema, PostErrorCode.InvalidRequest))
    slug: string,
  ): Promise<PostDetail> {
    return this.posts.getPublic(slug)
  }
}
