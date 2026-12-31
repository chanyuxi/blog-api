import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/module'

import { BoostRateLimit } from './boosts/rate-limit'
import { BoostsController } from './controllers/boosts'
import { CommentsController } from './controllers/comments'
import { PostLikesController } from './controllers/post-likes'
import { BoostsRepository } from './repository/boosts'
import { CommentsRepository } from './repository/comments'
import { PostLikesRepository } from './repository/post-likes'
import { BoostsService } from './services/boosts'
import { CommentsService } from './services/comments'
import { PostLikesService } from './services/post-likes'

@Module({
  controllers: [BoostsController, CommentsController, PostLikesController],
  imports: [UserProfilesModule],
  providers: [
    BoostRateLimit,
    BoostsRepository,
    BoostsService,
    CommentsRepository,
    CommentsService,
    PostLikesRepository,
    PostLikesService,
  ],
})
export class InteractionsModule {}
