import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type {
  AuthorPostListQuery,
  CreatePostRequest,
  DeletePostResponse,
  PostEditor,
  PostList,
  PostSummary,
  PublishPostRequest,
  UpdatePostRequest,
} from '@chanyuxi/blog-contracts/posts'

import {
  authorPostListQuerySchema,
  createPostRequestSchema,
  deletePostResponseSchema,
  postEditorSchema,
  postIdSchema,
  postListSchema,
  postSummarySchema,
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
  SerializeOptions,
} from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser } from '@/modules/auth/session/decorator'

import { AuthorPostsService } from '../services/author'

const idPipe = validate(postIdSchema)
const pagePipe = validate(authorPostListQuerySchema)

@Controller('me/posts')
export class AuthorPostsController {
  constructor(
    @Inject(AuthorPostsService)
    private readonly authorPostsService: AuthorPostsService,
  ) {}

  @PerMinute(10)
  @Post()
  @SerializeOptions({ schema: postEditorSchema })
  async create(
    @CurrentUser() user: VerifiedUser,
    @Body(validate(createPostRequestSchema))
    body: CreatePostRequest,
  ): Promise<PostEditor> {
    return this.authorPostsService.create(user.id, body)
  }

  @Get(':id')
  @SerializeOptions({ schema: postEditorSchema })
  async editor(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
  ): Promise<PostEditor> {
    return this.authorPostsService.getEditor(user.id, id)
  }

  @Get()
  @SerializeOptions({ schema: postListSchema })
  async mine(
    @CurrentUser() user: VerifiedUser,
    @Query(pagePipe) page: AuthorPostListQuery,
  ): Promise<PostList> {
    return this.authorPostsService.listMine(user.id, page.limit, page.cursor)
  }

  @Post(':id/publish')
  @SerializeOptions({ schema: postSummarySchema })
  async publish(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
    @Body(validate(publishPostRequestSchema))
    body: PublishPostRequest,
  ): Promise<PostSummary> {
    return this.authorPostsService.publish(user.id, id, body.version)
  }

  @Delete(':id')
  @SerializeOptions({ schema: deletePostResponseSchema })
  async remove(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
  ): Promise<DeletePostResponse> {
    await this.authorPostsService.delete(user.id, id)

    return { id }
  }

  @Patch(':id')
  @PerMinute(30)
  @SerializeOptions({ schema: postEditorSchema })
  async update(
    @CurrentUser() user: VerifiedUser,
    @Param('id', idPipe) id: string,
    @Body(validate(updatePostRequestSchema))
    body: UpdatePostRequest,
  ): Promise<PostEditor> {
    return this.authorPostsService.update(user.id, id, body)
  }
}
