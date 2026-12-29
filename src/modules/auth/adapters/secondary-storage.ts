import type { SecondaryStorage } from 'better-auth'
import type { RedisClientType } from 'redis'

import { REDIS_KEY_PREFIX, redisCommand } from '@/infra/redis/command'

const KEY_PREFIX = `${REDIS_KEY_PREFIX}auth:`

// Secondary-storage keys must stay namespaced away from API rate-limit keys.
const getAndDeleteScript = `
local value = redis.call('GET', KEYS[1])
if value then redis.call('DEL', KEYS[1]) end
return value
`

const incrementScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`

/** Shares Better Auth sessions and rate limits across API replicas through Redis. */
export function createRedisSecondaryStorage(
  client: RedisClientType,
): SecondaryStorage {
  function key(name: string) {
    return `${KEY_PREFIX}${name}`
  }

  return {
    async delete(name) {
      await redisCommand(client).del(key(name))
    },

    async get(name) {
      return redisCommand(client).get(key(name))
    },

    async getAndDelete(name) {
      return redisCommand(client).eval(getAndDeleteScript, {
        keys: [key(name)],
      })
    },

    async increment(name, ttl) {
      const count = await redisCommand(client).eval(incrementScript, {
        arguments: [String(ttl)],
        keys: [key(name)],
      })

      return Number(count)
    },

    async set(name, value, ttl) {
      const command = redisCommand(client)

      if (ttl === undefined) {
        await command.set(key(name), value)
      }
      else {
        await command.set(key(name), value, { EX: ttl })
      }
    },
  }
}
