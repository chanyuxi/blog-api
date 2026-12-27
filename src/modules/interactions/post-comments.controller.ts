import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type {
  Comment,
  CommentList,
  CommentListQuery,
  CreateCommentRequest,
  DeleteCommentResponse,
} from '@chanyuxi/blog-contracts/interactions'

import {
  CommentErrorCode,
  commentIdSchema,
  commentListQuerySchema,
  createCommentRequestSchema,
} from '@chanyuxi/blog-contracts/interactions'
import { postSlugSchema } from '@chanyuxi/blog-contracts/posts'
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common'

import { validate } from '@/core/http'
import { PerMinute, Public } from '@/core/metadata'
import { CurrentUser } from '@/modules/auth/auth.session.guard'

import { CommentsService } from './comments.service'

const slugPipe = validate(postSlugSchema, CommentErrorCode.InvalidRequest)
const idPipe = validate(commentIdSchema, CommentErrorCode.InvalidRequest)
const listPipe = validate(commentListQuerySchema, CommentErrorCode.InvalidRequest)
const createPipe = validate(
  createCommentRequestSchema,
  CommentErrorCode.InvalidRequest,
)

@Controller('posts')
export class PostCommentsController {
  constructor(
    @Inject(CommentsService) private readonly comments: CommentsService,
  ) {}

  @PerMinute(5)
  @Post(':slug/comments')
  async create(
    @CurrentUser() user: VerifiedUser,
    @Param('slug', slugPipe) slug: string,
    @Body(createPipe) body: CreateCommentRequest,
  ): Promise<Comment> {
    return this.comments.create(user.id, slug, body, user.name)
  }

  @Get(':slug/comments')
  @Public()
  async list(
    @Param('slug', slugPipe) slug: string,
    @Query(listPipe) query: CommentListQuery,
  ): Promise<CommentList> {
    return this.comments.list(slug, query)
  }

  @Delete(':slug/comments/:id')
  @PerMinute(20)
  async remove(
    @CurrentUser() user: VerifiedUser,
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
  ): Promise<DeleteCommentResponse> {
    return this.comments.delete(user.id, slug, id)
  }
}
