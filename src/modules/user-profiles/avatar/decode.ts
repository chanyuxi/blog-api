import type { DecodedAvatar } from '../interface'
import type { ProfileAvatarMimeType } from '@chanyuxi/blog-contracts/profiles'

import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import {
  MAX_PROFILE_AVATAR_BYTES,
  MAX_PROFILE_AVATAR_ENCODED_LENGTH,
  PROFILE_AVATAR_MIME_TYPES,
} from '@chanyuxi/blog-contracts/profiles'

import { HttpError } from '@/core/http/error'
import { encodeWebp } from '@/infra/images/webp'

const DATA_URL_PATTERN
  = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/

const MAGIC_BYTES: Record<ProfileAvatarMimeType, Array<number>> = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
}

export async function decodeAvatarDataUrl(dataUrl: string): Promise<DecodedAvatar> {
  if (dataUrl.length > MAX_PROFILE_AVATAR_ENCODED_LENGTH) {
    throw invalidAvatar()
  }

  const match = DATA_URL_PATTERN.exec(dataUrl)

  if (!match) {
    throw invalidAvatar()
  }

  const [, rawContentType, base64] = match
  const contentType = rawContentType as ProfileAvatarMimeType

  if (
    base64 === undefined
    || !PROFILE_AVATAR_MIME_TYPES.includes(contentType)
  ) {
    throw invalidAvatar()
  }

  const bytes = Buffer.from(base64, 'base64')

  if (bytes.byteLength > MAX_PROFILE_AVATAR_BYTES || bytes.toString('base64') !== base64) {
    throw invalidAvatar()
  }

  if (!startsWith(bytes, MAGIC_BYTES[contentType])) {
    throw invalidAvatar()
  }

  // WebP is a RIFF container; its second magic word sits at offset 8.
  if (
    contentType === 'image/webp'
    && !startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    throw invalidAvatar()
  }

  const webp = await encodeWebp(bytes, contentType, {
    fit: 'cover',
    maxBytes: 256 * 1024,
    maxEdge: 512,
    maxInputPixels: 4096 * 4096,
    quality: 82,
  }).catch(() => {
    throw invalidAvatar()
  })

  return {
    bytes: webp,
    contentHash: createHash('sha256').update(webp).digest('hex').slice(0, 16),
    contentType: 'image/webp',
    extension: 'webp',
  }
}

function invalidAvatar(): HttpError {
  return HttpError.invalidRequest(
    'The uploaded photo is not valid or is too large',
    [{ code: ApiErrorCode.InvalidRequest, path: 'avatar' }],
  )
}

function startsWith(bytes: Uint8Array, signature: Array<number>, offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte)
}
