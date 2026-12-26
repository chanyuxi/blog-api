import type { RedisClientType } from 'redis'

export const REDIS_KEY_PREFIX = 'blog:'
export const REDIS_COMMAND_TIMEOUT_MS = 1500

/** Applies the shared per-command timeout so a degraded Redis never stalls requests. */
export function redisCommand(client: RedisClientType): RedisClientType {
  return client.withCommandOptions({
    abortSignal: AbortSignal.timeout(REDIS_COMMAND_TIMEOUT_MS),
  })
}
