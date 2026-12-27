import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/user-profiles.module'

import { CommentsService } from './comments.service'
import { InteractionsRepository } from './interactions.repository'
import { LikesService } from './likes.service'
import { PostCommentsController } from './post-comments.controller'
import { PostLikesController } from './post-likes.controller'

@Module({
  controllers: [PostCommentsController, PostLikesController],
  imports: [UserProfilesModule],
  providers: [InteractionsRepository, LikesService, CommentsService],
})
export class InteractionsModule {}
