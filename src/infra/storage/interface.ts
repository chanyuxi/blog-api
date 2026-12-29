import type { PUBLIC_BUCKETS } from './public-storage'

export type PublicBucket = keyof typeof PUBLIC_BUCKETS

export interface PublicStorage {
  /** Upload the bytes to a public bucket and return the key and public URL. */
  put: (
    bucket: PublicBucket,
    key: string,
    body: Uint8Array,
    contentType: string,
  ) => Promise<StoredObject>

  /** Delete a managed object by URL and ignore URLs outside the configured buckets. */
  remove: (url: string) => Promise<void>
}

export interface StoredObject {
  key: string
  url: string
}
