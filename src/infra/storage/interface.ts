import type { PUBLIC_IMAGE_PREFIXES } from './public-storage'

export type PublicImagePrefix = (typeof PUBLIC_IMAGE_PREFIXES)[number]

export interface PublicStorage {
  /** Upload a content-addressed image and return its full object key and CDN URL. */
  put: (
    prefix: PublicImagePrefix,
    key: string,
    body: Uint8Array,
    contentType: string,
  ) => Promise<StoredObject>

  /** Ignore URLs outside the caller's prefix on the configured public origin. */
  remove: (prefix: PublicImagePrefix, url: string) => Promise<void>
}

export interface StoredObject {
  key: string
  url: string
}
