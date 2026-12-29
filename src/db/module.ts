import type { OnApplicationShutdown } from '@nestjs/common'

import { Global, Inject, Logger, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Pool } from 'pg'

import { createDatabase } from './index'

export const DATABASE_TOKEN = Symbol('DATABASE')
export const DATABASE_POOL_TOKEN = Symbol('DATABASE_POOL')

@Global()
@Module({
  exports: [DATABASE_TOKEN, DATABASE_POOL_TOKEN],
  providers: [
    {
      inject: [ConfigService],
      provide: DATABASE_POOL_TOKEN,
      useFactory: createPool,
    },
    {
      inject: [DATABASE_POOL_TOKEN],
      provide: DATABASE_TOKEN,
      useFactory: createDatabase,
    },
  ],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(
    @Inject(DATABASE_POOL_TOKEN) private readonly databasePool: Pool,
  ) {}

  async onApplicationShutdown() {
    await this.databasePool.end()
  }
}

function createPool(config: ConfigService) {
  const pool = new Pool({
    connectionString: config.getOrThrow<string>('DATABASE_URL'),
    connectionTimeoutMillis: 5000,

    idle_in_transaction_session_timeout: 15000,
    idleTimeoutMillis: 30000,
    max: config.getOrThrow<number>('DB_POOL_MAX'),
    statement_timeout: 15000,
  })

  pool.on('error', () =>
    Logger.error('Idle PostgreSQL connection failed', 'Database'),
  )

  return pool
}
