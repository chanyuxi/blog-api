import type { RedisClientType } from 'redis'

export const REDIS_KEY_PREFIX = 'blog:'
export const REDIS_COMMAND_TIMEOUT_MS = 1500

/** Bound each command so a degraded Redis cannot stall requests. */
export function redisCommand(client: RedisClientType): RedisClientType {
  return client.withCommandOptions({
    abortSignal: AbortSignal.timeout(REDIS_COMMAND_TIMEOUT_MS),
  })
}
