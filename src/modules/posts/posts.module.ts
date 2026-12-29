import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/user-profiles.module'

import { MePostsController } from './controllers/author.controller'
import { PostsController } from './controllers/public.controller'
import { PostsRepository } from './repository/posts.repository'
import { AuthorPostsService } from './services/author.service'
import { PublicPostsService } from './services/public.service'

@Module({
  controllers: [PostsController, MePostsController],
  imports: [UserProfilesModule],
  providers: [PostsRepository, AuthorPostsService, PublicPostsService],
})
export class PostsModule {}
