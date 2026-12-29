import type { BlogDatabase } from '@/db/database.module'
import type { RedisClientType } from 'redis'

import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'
import { sql } from 'drizzle-orm'

import { Public } from '@/core/http/decorators'
import { DATABASE } from '@/db/database.module'
import { redisCommand } from '@/infra/redis/command'
import { REDIS } from '@/infra/redis/redis.module'

@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  constructor(
    @Inject(DATABASE) private readonly db: BlogDatabase,
    @Inject(REDIS) private readonly redis: null | RedisClientType,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok' }
  }

  @Get('ready')
  async ready() {
    try {
      await Promise.all([
        this.db.execute(sql`SELECT 1`),
        this.redis ? redisCommand(this.redis).ping() : undefined,
      ])

      return {
        dependencies: { postgres: 'ok', redis: this.redis ? 'ok' : 'disabled' },
        status: 'ok',
      }
    }
    catch {
      throw new ServiceUnavailableException()
    }
  }
}
