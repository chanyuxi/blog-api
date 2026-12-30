import { Header, SetMetadata } from '@nestjs/common'

export const SKIP_ENVELOPE = Symbol('SKIP_ENVELOPE')

/** Return the payload without the { data, meta } wrapper, e.g. for NDJSON streams. */
export const SkipEnvelope = () => SetMetadata(SKIP_ENVELOPE, true)

/** Allow shared caches to reuse this response. Use only for viewer-independent data. */
export const PublicCache = () =>
  Header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
