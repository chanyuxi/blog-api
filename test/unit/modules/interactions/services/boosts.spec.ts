import type { BoostsRepositoryPort } from '@/modules/interactions/boosts/interface'

import { randomUUID } from 'node:crypto'

import { boostBodySchema, boostListQuerySchema, countCodePoints } from '@chanyuxi/blog-contracts/interactions'
import { ThrottlerStorageService } from '@nestjs/throttler'
import { expect, it, vi } from 'vitest'

import { BoostRateLimit } from '@/modules/interactions/boosts/rate-limit'
import { BoostsService } from '@/modules/interactions/services/boosts'
import { boostCursor } from '@/shared/boosts/pagination'

it('validates controls before trimming and counts Unicode code points', () => {
  expect(countCodePoints('👍🏽')).toBe(2)
  expect(boostBodySchema.parse(`  ${'🔥'.repeat(16)}  `)).toBe('🔥'.repeat(16))

  for (const body of ['', '   ', 'a\r', '\na', '\ta', 'a\u0085', '\u2028a', 'a\u2029', '🔥'.repeat(17)]) {
    expect(boostBodySchema.safeParse(body).success).toBe(false)
  }
  expect(boostListQuerySchema.parse({})).toEqual({ limit: 30 })
  expect(boostListQuerySchema.safeParse({ cursor: 'invalid!' }).success).toBe(false)
  expect(boostListQuerySchema.safeParse({ limit: 51 }).success).toBe(false)
})

it('binds cursors to target type and ID before reading and checks roles before deleting', async () => {
  const boosts: BoostsRepositoryPort = { get: vi.fn(), list: vi.fn(), put: vi.fn(), remove: vi.fn() }
  const storage = new ThrottlerStorageService()
  const service = new BoostsService(boosts, { getRole: async () => 'user' }, new BoostRateLimit(storage))
  const id = randomUUID()
  const cursor = boostCursor({ id }).encode({ createdAt: new Date(), id: randomUUID() })!

  for (const target of [{ id: randomUUID() }, { commentId: id, id }]) {
    await expect(service.list(target, { cursor, limit: 10 })).rejects.toMatchObject({ status: 400 })
  }

  expect(boosts.list).not.toHaveBeenCalled()
  await expect(service.delete(randomUUID(), { id }, randomUUID())).rejects.toMatchObject({ status: 403 })
  expect(boosts.remove).not.toHaveBeenCalled()
})
