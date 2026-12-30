import type { Database } from '@/db'
import type { RedisClientType } from 'redis'

import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'
import { redisCommand } from '@/infra/redis/command'
import { REDIS_CLIENT_TOKEN } from '@/infra/redis/module'

import { pingDatabase } from '../repository/sql/queries'

@Injectable()
export class HealthService {
  constructor(
    @Inject(DATABASE_TOKEN)
    private readonly database: Database,
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: null | RedisClientType,
  ) {}

  async checkReadiness() {
    try {
      await Promise.all([
        pingDatabase(this.database),
        this.redisClient ? redisCommand(this.redisClient).ping() : undefined,
      ])
    }
    catch {
      throw new ServiceUnavailableException()
    }

    return {
      dependencies: {
        postgres: 'ok',
        redis: this.redisClient ? 'ok' : 'disabled',
      },
      status: 'ok',
    }
  }
}
