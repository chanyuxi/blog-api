import type { AppConfig } from '@/core/config/env'

import { ConfigService } from '@nestjs/config'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { connectRedis } from '@/infra/redis/client'
import { RedisModule } from '@/infra/redis/redis.module'

const createClient = vi.hoisted(() => vi.fn())

vi.mock('redis', () => ({ createClient }))

afterEach(() => {
  vi.unstubAllEnvs()
  createClient.mockReset()
})

describe('RedisModule', () => {
  it('skips connection and shutdown when Redis is disabled', () => {
    vi.stubEnv('REDIS_URL', undefined)

    const client = connectRedis(new ConfigService<AppConfig, true>())

    expect(client).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
    expect(() => new RedisModule(client).onApplicationShutdown()).not.toThrow()
  })

  it('connects once and only destroys an open client', () => {
    const redis = {
      connect: vi.fn().mockResolvedValue(undefined),
      destroy: vi.fn(),
      isOpen: false,
      on: vi.fn(),
    }
    const config = new ConfigService<AppConfig, true>({
      REDIS_URL: 'redis://localhost:6379',
    })

    createClient.mockReturnValue(redis)

    const client = connectRedis(config)
    const module = new RedisModule(client)

    expect(client).toBe(redis)
    expect(redis.connect).toHaveBeenCalledTimes(1)
    module.onApplicationShutdown()
    expect(redis.destroy).not.toHaveBeenCalled()

    redis.isOpen = true
    module.onApplicationShutdown()
    expect(redis.destroy).toHaveBeenCalledTimes(1)
  })
})
