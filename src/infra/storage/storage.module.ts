import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { PUBLIC_STORAGE } from './public-storage'
import { createPublicStorage } from './s3'

@Module({
  exports: [PUBLIC_STORAGE],
  providers: [
    {
      inject: [ConfigService],
      provide: PUBLIC_STORAGE,
      useFactory: createPublicStorage,
    },
  ],
})
export class StorageModule {}
