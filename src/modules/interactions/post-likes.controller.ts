import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

import {
  LikeErrorCode,
} from '@chanyuxi/blog-contracts/interactions'
import { postSlugSchema } from '@chanyuxi/blog-contracts/posts'
import {
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Put,
} from '@nestjs/common'

import { validate } from '@/core/http'
import { PerMinute } from '@/core/metadata'
import { CurrentUser } from '@/modules/auth/auth.session.guard'

import { LikesService } from './likes.service'

const slugPipe = validate(postSlugSchema, LikeErrorCode.InvalidRequest)

@Controller('posts')
export class PostLikesController {
  constructor(@Inject(LikesService) private readonly likes: LikesService) {}

  @PerMinute(30)
  @Put(':slug/like')
  async like(
    @CurrentUser() user: VerifiedUser,
    @Param('slug', slugPipe) slug: string,
  ): Promise<LikeState> {
    return this.likes.like(user.id, slug)
  }

  @Get(':slug/like')
  async state(
    @CurrentUser() user: VerifiedUser,
    @Param('slug', slugPipe) slug: string,
  ): Promise<LikeState> {
    return this.likes.state(user.id, slug)
  }

  @Delete(':slug/like')
  @PerMinute(30)
  async unlike(
    @CurrentUser() user: VerifiedUser,
    @Param('slug', slugPipe) slug: string,
  ): Promise<LikeState> {
    return this.likes.unlike(user.id, slug)
  }
}
