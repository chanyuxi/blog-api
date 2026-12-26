import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/user-profiles.module'

import { MePostsController } from './me-posts.controller'
import { PostsController } from './posts.controller'
import { PostsRepository } from './posts.repository'
import { PostsService } from './posts.service'

@Module({
  controllers: [PostsController, MePostsController],
  imports: [UserProfilesModule],
  providers: [PostsRepository, PostsService],
})
export class PostsModule {}
