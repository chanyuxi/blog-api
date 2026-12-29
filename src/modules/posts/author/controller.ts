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
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser } from '@/modules/auth/session/decorator'

import { AuthorPostsService } from './service'

const idPipe = validate(postIdSchema)
const pagePipe = validate(postListQuerySchema)

@Controller('me/posts')
export class AuthorPostsController {
  constructor(
    @Inject(AuthorPostsService)
    private readonly authorPostsService: AuthorPostsService,
  ) {}

  @PerMinute(10)
  @Post()
  async create(
    @CurrentUser() user: VerifiedUser,
    @Body(validate(createPostRequestSchema))
    body: CreatePostRequest,
  ) {
    return this.authorPostsService.create(user.id, body)
  }

  @Get(':id')
  async editor(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
  ) {
    return this.authorPostsService.getEditor(user.id, id)
  }

  @Get()
  async mine(
    @CurrentUser() user: VerifiedUser,
    @Query(pagePipe) page: PostListQuery,
  ): Promise<PostList> {
    return this.authorPostsService.listMine(user.id, page.limit, page.cursor)
  }

  @Post(':id/publish')
  async publish(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
    @Body(validate(publishPostRequestSchema))
    body: PublishPostRequest,
  ) {
    return this.authorPostsService.publish(user.id, id, body.version)
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
  ): Promise<DeletePostResponse> {
    await this.authorPostsService.delete(user.id, id)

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
    return this.authorPostsService.update(user.id, id, body)
  }
}
