import { Module } from '@nestjs/common'

import { StorageModule } from '@/infra/storage/module'

import { UserProfilesController } from './controller'
import { UserProfilesRepository } from './repository'
import { UserProfilesService } from './service'

@Module({
  controllers: [UserProfilesController],
  exports: [UserProfilesService],
  imports: [StorageModule],
  providers: [UserProfilesRepository, UserProfilesService],
})
export class UserProfilesModule {}
