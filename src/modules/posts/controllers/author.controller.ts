import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type {
  CreatePostRequest,
  DeletePostResponse,
  PostList,
  PostListQuery,
  PublishPostRequest,
  UpdatePostRequest,
} from '@chanyuxi/blog-contracts/posts'

import {
  createPostRequestSchema,
  postIdSchema,
  postListQuerySchema,
  publishPostRequestSchema,
  updatePostRequestSchema,
} from '@chanyuxi/blog-contracts/posts'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/validation.pipe'
import { CurrentUser } from '@/modules/auth/session/current-user.decorator'

import { AuthorPostsService } from '../services/author.service'

const idPipe = validate(postIdSchema)
const pagePipe = validate(postListQuerySchema)

@Controller('me/posts')
export class MePostsController {
  constructor(
    @Inject(AuthorPostsService) private readonly posts: AuthorPostsService,
  ) {}

  @HttpCode(200)
  @PerMinute(10)
  @Post()
  async create(
    @CurrentUser() user: VerifiedUser,
    @Body(validate(createPostRequestSchema))
    body: CreatePostRequest,
  ) {
    return this.posts.create(user.id, body, user.name)
  }

  @Get(':id')
  async editor(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
  ) {
    return this.posts.getEditor(user.id, id)
  }

  @Get()
  async mine(
    @CurrentUser() user: VerifiedUser,
    @Query(pagePipe) page: PostListQuery,
  ): Promise<PostList> {
    return this.posts.listMine(user.id, page.limit, page.cursor)
  }

  @HttpCode(200)
  @Post(':id/publish')
  async publish(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
    @Body(validate(publishPostRequestSchema))
    body: PublishPostRequest,
  ) {
    return this.posts.publish(user.id, id, body.version)
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
  ): Promise<DeletePostResponse> {
    await this.posts.delete(user.id, id)

    return { id }
  }

  @Patch(':id')
  @PerMinute(30)
  async update(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
    @Body(validate(updatePostRequestSchema))
    body: UpdatePostRequest,
  ) {
    return this.posts.update(user.id, id, body)
  }
}
