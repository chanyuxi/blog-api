import { minutes, Throttle } from '@nestjs/throttler'

/** Override the default throttler's request limit for a one-minute window. */
export const PerMinute = (limit: number) =>
  Throttle({ default: { limit, ttl: minutes(1) } })
