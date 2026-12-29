import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/user-profiles.module'

import { PostCommentsController } from './comments/comments.controller'
import { CommentsRepository } from './comments/comments.repository'
import { CommentsService } from './comments/comments.service'
import { PostLikesController } from './likes/likes.controller'
import { LikesRepository } from './likes/likes.repository'
import { LikesService } from './likes/likes.service'

@Module({
  controllers: [PostCommentsController, PostLikesController],
  imports: [UserProfilesModule],
  providers: [
    CommentsRepository,
    CommentsService,
    LikesRepository,
    LikesService,
  ],
})
export class InteractionsModule {}
