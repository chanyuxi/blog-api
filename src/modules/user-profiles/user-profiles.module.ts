import type { AppConfig } from '@/core/config'
import type { PublicStorage } from '@/core/storage'

import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { createPublicStorage, PUBLIC_STORAGE } from '@/core/storage'

import { UserProfilesController } from './user-profiles.controller'
import { UserProfilesRepository } from './user-profiles.repository'
import { UserProfilesService } from './user-profiles.service'

@Module({
  controllers: [UserProfilesController],
  exports: [UserProfilesService],
  providers: [
    UserProfilesRepository,
    {
      inject: [ConfigService],
      provide: PUBLIC_STORAGE,
      useFactory: (
        config: ConfigService<AppConfig, true>,
      ): null | PublicStorage => createPublicStorage(config) ?? null,
    },
    UserProfilesService,
  ],
})
export class UserProfilesModule {}
