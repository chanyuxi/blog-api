import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

import { likeStateSchema } from '@chanyuxi/blog-contracts/interactions'
import { postIdSchema } from '@chanyuxi/blog-contracts/posts'
import {
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Put,
  SerializeOptions,
} from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser } from '@/modules/auth/session/decorator'

import { PostLikesService } from '../services/post-likes'

const postIdPipe = validate(postIdSchema)

@Controller('posts')
@SerializeOptions({ schema: likeStateSchema })
export class PostLikesController {
  constructor(
    @Inject(PostLikesService) private readonly postLikesService: PostLikesService,
  ) {}

  @PerMinute(30)
  @Put(':id/like')
  async like(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
  ): Promise<LikeState> {
    return this.postLikesService.like(user.id, postId)
  }

  @Get(':id/like')
  async state(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
  ): Promise<LikeState> {
    return this.postLikesService.state(user.id, postId)
  }

  @Delete(':id/like')
  @PerMinute(30)
  async unlike(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
  ): Promise<LikeState> {
    return this.postLikesService.unlike(user.id, postId)
  }
}
