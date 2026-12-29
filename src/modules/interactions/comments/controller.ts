import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type {
  Comment,
  CommentList,
  CommentListQuery,
  CreateCommentRequest,
  DeleteCommentResponse,
} from '@chanyuxi/blog-contracts/interactions'

import {
  commentIdSchema,
  commentListQuerySchema,
  createCommentRequestSchema,
} from '@chanyuxi/blog-contracts/interactions'
import { postIdSchema } from '@chanyuxi/blog-contracts/posts'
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

import { PerMinute, Public } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser } from '@/modules/auth/session/decorator'

import { CommentsService } from './service'

const postIdPipe = validate(postIdSchema)
const commentIdPipe = validate(commentIdSchema)
const listPipe = validate(commentListQuerySchema)
const createPipe = validate(createCommentRequestSchema)

@Controller('posts')
export class CommentsController {
  constructor(
    @Inject(CommentsService)
    private readonly commentsService: CommentsService,
  ) {}

  @PerMinute(5)
  @Post(':id/comments')
  async create(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
    @Body(createPipe) body: CreateCommentRequest,
  ): Promise<Comment> {
    return this.commentsService.create(user.id, postId, body)
  }

  @Get(':id/comments')
  @Public()
  async list(
    @Param('id', postIdPipe) postId: string,
    @Query(listPipe) query: CommentListQuery,
  ): Promise<CommentList> {
    return this.commentsService.list(postId, query)
  }

  @Delete(':id/comments/:commentId')
  @PerMinute(20)
  async remove(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
    @Param('commentId', commentIdPipe) commentId: string,
  ): Promise<DeleteCommentResponse> {
    return this.commentsService.delete(user.id, postId, commentId)
  }
}
