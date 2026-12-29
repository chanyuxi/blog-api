import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/module'

import { CommentsController } from './comments/controller'
import { CommentsRepository } from './comments/repository'
import { CommentsService } from './comments/service'
import { LikesController } from './likes/controller'
import { LikesRepository } from './likes/repository'
import { LikesService } from './likes/service'

@Module({
  controllers: [CommentsController, LikesController],
  imports: [UserProfilesModule],
  providers: [
    CommentsRepository,
    CommentsService,
    LikesRepository,
    LikesService,
  ],
})
export class InteractionsModule {}
