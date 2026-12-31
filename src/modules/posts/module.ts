import { Module } from '@nestjs/common'

import { UserProfilesModule } from '@/modules/user-profiles/module'

import { AuthorPostsController } from './controllers/author'
import { DiscoveryController } from './controllers/discovery'
import { PublicPostsController } from './controllers/public'
import { PostsRepository } from './repository/repository'
import { AuthorPostsService } from './services/author'
import { DiscoveryService } from './services/discovery'
import { PublicPostsService } from './services/public'

@Module({
  controllers: [DiscoveryController, PublicPostsController, AuthorPostsController],
  imports: [UserProfilesModule],
  providers: [DiscoveryService, PostsRepository, AuthorPostsService, PublicPostsService],
})
export class PostsModule {}
