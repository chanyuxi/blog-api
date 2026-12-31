import type { PublicStorage } from './interface'
import type { AppConfig } from '@/core/config/env'
import type { ConfigService } from '@nestjs/config'

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'

import { PUBLIC_IMAGE_PREFIXES } from './public-storage'

/** Return null when object storage is disabled. */
export function createPublicStorage(
  config: ConfigService<AppConfig, true>,
): null | PublicStorage {
  const accessKeyId = config.get('S3_ACCESS_KEY_ID', { infer: true })
  const secretAccessKey = config.get('S3_SECRET_ACCESS_KEY', { infer: true })

  if (!accessKeyId || !secretAccessKey) {
    return null
  }

  const bucket = config.getOrThrow('S3_BUCKET', { infer: true })
  const publicUrl = config.getOrThrow('S3_PUBLIC_URL', { infer: true })
  const client = new S3Client({
    credentials: { accessKeyId, secretAccessKey },
    endpoint: config.getOrThrow('S3_ENDPOINT', { infer: true }),
    forcePathStyle: true,
    region: config.getOrThrow('S3_REGION', { infer: true }),
    requestChecksumCalculation: 'WHEN_REQUIRED',
  })

  return {
    async put(prefix, path, body, contentType) {
      if (!PUBLIC_IMAGE_PREFIXES.includes(prefix) || !isImagePath(path)) {
        throw new Error('Invalid public image key')
      }

      const key = `${prefix}/${path}`

      await client.send(
        new PutObjectCommand({
          // Content-hashed keys never change contents, so responses may be
          // cached aggressively by browsers and proxies.
          Body: body,
          Bucket: bucket,
          CacheControl: 'public, max-age=31536000, immutable',
          ContentType: contentType,
          Key: key,
        }),
      )

      return { key, url: `${publicUrl}/${key}` }
    },

    async remove(prefix, url) {
      const base = `${publicUrl}/${prefix}/`

      if (!PUBLIC_IMAGE_PREFIXES.includes(prefix) || !url.startsWith(base)) {
        return
      }

      const path = url.slice(base.length)

      if (isImagePath(path)) {
        await client.send(
          new DeleteObjectCommand({ Bucket: bucket, Key: `${prefix}/${path}` }),
        )
      }
    },
  }
}

// Only server-generated paths. Reject dot segments, escapes and URL suffixes.
function isImagePath(path: string) {
  return path.split('/').every(segment => /^[\w-][\w.-]*$/.test(segment))
}
