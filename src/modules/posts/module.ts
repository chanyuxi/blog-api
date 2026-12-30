import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/module'

import { AuthorPostsController } from './controllers/author'
import { PublicPostsController } from './controllers/public'
import { PostsRepository } from './repository/repository'
import { AuthorPostsService } from './services/author'
import { PublicPostsService } from './services/public'

@Module({
  controllers: [PublicPostsController, AuthorPostsController],
  imports: [UserProfilesModule],
  providers: [PostsRepository, AuthorPostsService, PublicPostsService],
})
export class PostsModule {}
