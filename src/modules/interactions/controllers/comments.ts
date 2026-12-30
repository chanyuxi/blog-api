import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type {
  Comment,
  CommentList,
  CommentListQuery,
  CommentReplyList,
  CreateCommentRequest,
  DeleteCommentResponse,
  LikeState,
} from '@chanyuxi/blog-contracts/interactions'

import {
  commentIdSchema,
  commentListQuerySchema,
  commentListSchema,
  commentReplyListSchema,
  commentSchema,
  createCommentRequestSchema,
  deleteCommentResponseSchema,
  likeStateSchema,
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
  Put,
  Query,
  SerializeOptions,
} from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser, OptionalSession } from '@/modules/auth/session/decorator'

import { CommentsService } from '../services/comments'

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
  @SerializeOptions({ schema: commentSchema })
  async create(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
    @Body(createPipe) body: CreateCommentRequest,
  ): Promise<Comment> {
    return this.commentsService.create(user.id, postId, body)
  }

  @PerMinute(30)
  @Put(':id/comments/:commentId/like')
  @SerializeOptions({ schema: likeStateSchema })
  async like(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
    @Param('commentId', commentIdPipe) commentId: string,
  ): Promise<LikeState> {
    return this.commentsService.setLike(user.id, postId, commentId, true)
  }

  @Get(':id/comments')
  @OptionalSession()
  @SerializeOptions({ schema: commentListSchema })
  async list(
    @Param('id', postIdPipe) postId: string,
    @Query(listPipe) query: CommentListQuery,
    @CurrentUser() user?: VerifiedUser,
  ): Promise<CommentList> {
    return this.commentsService.list(postId, query, user?.id)
  }

  @Get(':id/comments/:commentId/replies')
  @OptionalSession()
  @SerializeOptions({ schema: commentReplyListSchema })
  async listReplies(
    @Param('id', postIdPipe) postId: string,
    @Param('commentId', commentIdPipe) rootId: string,
    @Query(listPipe) query: CommentListQuery,
    @CurrentUser() user?: VerifiedUser,
  ): Promise<CommentReplyList> {
    return this.commentsService.listReplies(postId, rootId, query, user?.id)
  }

  @Delete(':id/comments/:commentId')
  @PerMinute(20)
  @SerializeOptions({ schema: deleteCommentResponseSchema })
  async remove(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
    @Param('commentId', commentIdPipe) commentId: string,
  ): Promise<DeleteCommentResponse> {
    return this.commentsService.delete(user.id, postId, commentId)
  }

  @Delete(':id/comments/:commentId/like')
  @PerMinute(30)
  @SerializeOptions({ schema: likeStateSchema })
  async unlike(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
    @Param('commentId', commentIdPipe) commentId: string,
  ): Promise<LikeState> {
    return this.commentsService.setLike(user.id, postId, commentId, false)
  }
}
