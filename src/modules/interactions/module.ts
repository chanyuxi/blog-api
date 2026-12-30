import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/module'

import { CommentsController } from './controllers/comments'
import { PostLikesController } from './controllers/post-likes'
import { CommentsRepository } from './repository/comments'
import { PostLikesRepository } from './repository/post-likes'
import { CommentsService } from './services/comments'
import { PostLikesService } from './services/post-likes'

@Module({
  controllers: [CommentsController, PostLikesController],
  imports: [UserProfilesModule],
  providers: [
    CommentsRepository,
    CommentsService,
    PostLikesRepository,
    PostLikesService,
  ],
})
export class InteractionsModule {}
