import type { UserProfilesRepositoryPort } from '../profiles.repository'
import type { PublicStorage } from '@/infra/storage/public-storage'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { Logger } from '@nestjs/common'

import { HttpError } from '@/core/http/error'

import { decodeAvatarDataUrl } from './decode'

const logger = new Logger('UserProfilesService')

export async function removeAvatar(storage: null | PublicStorage, url: string) {
  try {
    await storage?.remove(url)
  }
  catch {
    logger.warn('Failed to remove an outdated avatar from storage')
  }
}

export async function removeUnusedAvatar(
  storage: null | PublicStorage,
  repository: Pick<UserProfilesRepositoryPort, 'isAvatarUrlUsed'>,
  url: string,
) {
  // Keep the object if we cannot confirm that it is unreferenced.
  const stillUsed = await repository.isAvatarUrlUsed(url).catch(() => true)

  if (!stillUsed) {
    await removeAvatar(storage, url)
  }
}

export async function uploadAvatar(
  storage: null | PublicStorage,
  userId: string,
  dataUrl: string,
) {
  if (storage === null) {
    throw HttpError.serviceUnavailable(
      'Avatar storage is temporarily unavailable. You can still continue without a photo.',
      [{ code: ApiErrorCode.ServiceUnavailable, path: 'avatar' }],
    )
  }

  const avatar = decodeAvatarDataUrl(dataUrl)
  const key = `${userId}/${avatar.contentHash}.${avatar.extension}`
  const stored = await storage.put(
    'avatars',
    key,
    avatar.bytes,
    avatar.contentType,
  )

  return stored.url
}
