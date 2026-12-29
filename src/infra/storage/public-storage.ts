export const PUBLIC_BUCKETS = {
  avatars: 'avatars',
} as const

export const PUBLIC_STORAGE = Symbol('PublicStorage')

export type PublicBucket = keyof typeof PUBLIC_BUCKETS

export interface PublicStorage {
  put: (
    bucket: PublicBucket,
    key: string,
    body: Uint8Array,
    contentType: string,
  ) => Promise<StoredObject>
  remove: (url: string) => Promise<void>
}

export interface StoredObject {
  key: string
  url: string
}
