import type { PublicStorage } from './public-storage'
import type { AppConfig } from '@/core/config/env'
import type { ConfigService } from '@nestjs/config'

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'

import { PUBLIC_BUCKETS } from './public-storage'

const publicBucketNames = new Set<string>(Object.values(PUBLIC_BUCKETS))

/** Return null when object storage is disabled. */
export function createPublicStorage(
  config: ConfigService<AppConfig, true>,
): null | PublicStorage {
  const endpoint = config.get('STORAGE_ENDPOINT', { infer: true })
  const region = config.get('STORAGE_REGION', { infer: true })
  const accessKeyId = config.get('STORAGE_ACCESS_KEY_ID', { infer: true })
  const secretAccessKey = config.get('STORAGE_SECRET_ACCESS_KEY', { infer: true })

  if (
    endpoint === undefined
    || region === undefined
    || accessKeyId === undefined
    || secretAccessKey === undefined
  ) {
    return null
  }

  const publicEndpoint = endpoint.replace(/\/$/, '')
  const client = new S3Client({
    credentials: { accessKeyId, secretAccessKey },
    // Use S3-compatible path-style addressing.
    endpoint: publicEndpoint,
    forcePathStyle: true,
    region,
  })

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
      const object = objectForUrl(publicEndpoint, url)

      if (object === undefined) {
        return
      }

      await client.send(
        new DeleteObjectCommand({ Bucket: object.bucket, Key: object.key }),
      )
    },
  }
}

function objectForUrl(publicEndpoint: string, url: string) {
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
