import type { OnApplicationShutdown } from '@nestjs/common'

import { Global, Inject, Logger, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Pool } from 'pg'

import { createDatabase } from './index'

export type { BlogDatabase } from './index'

// TODO: 整个项目中此类标识没有统一的前缀或者后缀，使用者不知道导入的是普通的常量还是 Provider Name
export const DATABASE = Symbol('DATABASE')
export const DATABASE_POOL = Symbol('DATABASE_POOL')

@Global()
@Module({
  exports: [DATABASE, DATABASE_POOL],
  providers: [
    { inject: [ConfigService], provide: DATABASE_POOL, useFactory: createPool },
    { inject: [DATABASE_POOL], provide: DATABASE, useFactory: createDatabase },
  ],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown() {
    await this.pool.end()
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
