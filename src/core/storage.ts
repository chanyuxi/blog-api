import type { AppConfig } from './config'
import type { ConfigService } from '@nestjs/config'

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'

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

const publicBucketNames = new Set<string>(Object.values(PUBLIC_BUCKETS))

/** Builds the client from validated configuration; `undefined` disables uploads. */
export function createPublicStorage(
  config: ConfigService<AppConfig, true>,
): PublicStorage | undefined {
  const endpoint = config.get('STORAGE_ENDPOINT', { infer: true })
  const region = config.get('STORAGE_REGION', { infer: true })
  const accessKeyId = config.get('STORAGE_ACCESS_KEY_ID', { infer: true })
  const secretAccessKey = config.get('STORAGE_SECRET_ACCESS_KEY', {
    infer: true,
  })

  if (
    endpoint === undefined
    || region === undefined
    || accessKeyId === undefined
    || secretAccessKey === undefined
  ) {
    return undefined
  }

  const publicEndpoint = endpoint.replace(/\/$/, '')
  const client = new S3Client({
    credentials: { accessKeyId, secretAccessKey },
    // Use S3-compatible path-style addressing.
    endpoint: publicEndpoint,
    forcePathStyle: true,
    region,
  })

  function objectForUrl(url: string) {
    const prefix = `${publicEndpoint}/`

    if (!url.startsWith(prefix)) {
      return undefined
    }

    const remainder = url.slice(prefix.length)
    const slash = remainder.indexOf('/')

    if (slash === -1) {
      return undefined
    }

    const bucket = remainder.slice(0, slash)
    const key = remainder.slice(slash + 1)

    if (!publicBucketNames.has(bucket) || key === '') {
      return undefined
    }

    return { bucket, key }
  }

  return {
    async put(bucket, key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          // Content-hashed keys never change contents, so responses may be
          // cached aggressively by browsers and proxies.
          Body: body,
          Bucket: PUBLIC_BUCKETS[bucket],
          CacheControl: 'public, max-age=31536000, immutable',
          ContentType: contentType,
          Key: key,
        }),
      )

      return {
        key,
        url: `${publicEndpoint}/${PUBLIC_BUCKETS[bucket]}/${key}`,
      }
    },

    async remove(url) {
      const object = objectForUrl(url)

      if (object === undefined) {
        return
      }

      await client.send(
        new DeleteObjectCommand({ Bucket: object.bucket, Key: object.key }),
      )
    },
  }
}
