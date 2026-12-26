import { Header, SetMetadata } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'

export const IS_PUBLIC = Symbol('IS_PUBLIC')
export const SKIP_ENVELOPE = Symbol('SKIP_ENVELOPE')
export const Public = () => SetMetadata(IS_PUBLIC, true)
export const SkipEnvelope = () => SetMetadata(SKIP_ENVELOPE, true)
export const PublicCache = () =>
  Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
export const PerMinute = (limit: number) =>
  Throttle({ default: { limit, ttl: 60000 } })
