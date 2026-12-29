import type { RedisClientType } from 'redis'

import { describe, expect, it, vi } from 'vitest'

import { createRedisSecondaryStorage } from '@/modules/auth/adapters/secondary-storage'

function createClient() {
  const client = {
    del: vi.fn().mockResolvedValue(1),
    eval: vi.fn(),
    get: vi.fn().mockResolvedValue('value'),
    set: vi.fn().mockResolvedValue('OK'),
    withCommandOptions: vi.fn(),
  }

  client.withCommandOptions.mockReturnValue(client)

  return client as unknown as RedisClientType & typeof client
}

describe('createRedisSecondaryStorage', () => {
  it('namespaces keys and forwards session operations', async () => {
    const client = createClient()

    client.eval.mockResolvedValueOnce('gone').mockResolvedValueOnce(4)

    const storage = createRedisSecondaryStorage(client)

    await expect(storage.get('session-1')).resolves.toBe('value')
    expect(client.get).toHaveBeenCalledWith('blog:auth:session-1')

    await storage.set('session-1', 'payload', 3600)
    expect(client.set).toHaveBeenCalledWith('blog:auth:session-1', 'payload', {
      EX: 3600,
    })

    await storage.set('flag', '1')
    expect(client.set).toHaveBeenLastCalledWith('blog:auth:flag', '1')

    await expect(storage.getAndDelete('session-1')).resolves.toBe('gone')
    expect(client.eval).toHaveBeenCalledWith(
      expect.stringContaining('redis.call(\'DEL\''),
      { keys: ['blog:auth:session-1'] },
    )

    await expect(storage.increment('rate', 60)).resolves.toBe(4)
    expect(client.eval).toHaveBeenCalledWith(
      expect.stringContaining('redis.call(\'INCR\''),
      { arguments: ['60'], keys: ['blog:auth:rate'] },
    )

    await storage.delete('session-1')
    expect(client.del).toHaveBeenCalledWith('blog:auth:session-1')
  })
})
