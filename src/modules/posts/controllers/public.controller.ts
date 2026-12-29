import type { PostDetail, PostList, PostListQuery } from '@chanyuxi/blog-contracts/posts'

import { postListQuerySchema, postSlugSchema } from '@chanyuxi/blog-contracts/posts'
import { Controller, Get, Inject, Param, Query } from '@nestjs/common'

import { Public, PublicCache } from '@/core/http/decorators'
import { validate } from '@/core/http/validation.pipe'

import { PublicPostsService } from '../services/public.service'

const pagePipe = validate(postListQuerySchema)

@Controller('posts')
export class PostsController {
  constructor(
    @Inject(PublicPostsService) private readonly posts: PublicPostsService,
  ) {}

  @Get()
  @Public()
  @PublicCache()
  async published(@Query(pagePipe) page: PostListQuery): Promise<PostList> {
    return this.posts.listPublished(page.limit, page.cursor, page.search)
  }

  @Get(':slug')
  @Public()
  @PublicCache()
  async read(
    @Param('slug', validate(postSlugSchema)) slug: string,
  ): Promise<PostDetail> {
    return this.posts.getPublic(slug)
  }
}
