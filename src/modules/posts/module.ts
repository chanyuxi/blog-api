import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/module'

import { AuthorPostsController } from './author/controller'
import { AuthorPostsService } from './author/service'
import { PublicPostsController } from './public/controller'
import { PublicPostsService } from './public/service'
import { PostsRepository } from './repository'

@Module({
  controllers: [PublicPostsController, AuthorPostsController],
  imports: [UserProfilesModule],
  providers: [PostsRepository, AuthorPostsService, PublicPostsService],
})
export class PostsModule {}
