import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

import { postIdSchema } from '@chanyuxi/blog-contracts/posts'
import {
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Put,
} from '@nestjs/common'

import { PerMinute } from '@/core/http/decorators'
import { validate } from '@/core/http/pipe'
import { CurrentUser } from '@/modules/auth/session/decorator'

import { LikesService } from './service'

const postIdPipe = validate(postIdSchema)

@Controller('posts')
export class LikesController {
  constructor(
    @Inject(LikesService) private readonly likesService: LikesService,
  ) {}

  @PerMinute(30)
  @Put(':id/like')
  async like(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
  ): Promise<LikeState> {
    return this.likesService.like(user.id, postId)
  }

  @Get(':id/like')
  async state(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
  ): Promise<LikeState> {
    return this.likesService.state(user.id, postId)
  }

  @Delete(':id/like')
  @PerMinute(30)
  async unlike(
    @CurrentUser() user: VerifiedUser,
    @Param('id', postIdPipe) postId: string,
  ): Promise<LikeState> {
    return this.likesService.unlike(user.id, postId)
  }
}
