import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { PUBLIC_STORAGE_TOKEN } from './public-storage'
import { createPublicStorage } from './s3'

@Module({
  exports: [PUBLIC_STORAGE_TOKEN],
  providers: [
    {
      inject: [ConfigService],
      provide: PUBLIC_STORAGE_TOKEN,
      useFactory: createPublicStorage,
    },
  ],
})
export class StorageModule {}
