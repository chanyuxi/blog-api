import { Module } from '@nestjs/common'

import { StorageModule } from '@/infra/storage/storage.module'

import { UserProfilesController } from './profiles.controller'
import { UserProfilesRepository } from './profiles.repository'
import { UserProfilesService } from './profiles.service'

@Module({
  controllers: [UserProfilesController],
  exports: [UserProfilesService],
  imports: [StorageModule],
  providers: [UserProfilesRepository, UserProfilesService],
})
export class UserProfilesModule {}
