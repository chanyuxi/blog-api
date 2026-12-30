import { Module } from '@nestjs/common'

import { StorageModule } from '@/infra/storage/module'

import { UserProfilesController } from './controllers/profile'
import { UserProfilesRepository } from './repository/repository'
import { UserProfilesService } from './services/profile'

@Module({
  controllers: [UserProfilesController],
  exports: [UserProfilesService],
  imports: [StorageModule],
  providers: [UserProfilesRepository, UserProfilesService],
})
export class UserProfilesModule {}
