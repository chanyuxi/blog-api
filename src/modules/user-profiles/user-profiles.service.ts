import type { UserProfilesRepositoryPort } from './user-profiles.repository'
import type { PublicStorage } from '@/core/storage'
import type { UserProfile } from '@/db/schema/app'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  MeProfile,
  ProfileSetupRequest,
} from '@chanyuxi/blog-contracts/profiles'

import { ProfileSetupErrorCode } from '@chanyuxi/blog-contracts/profiles'
import { Inject, Injectable, Logger } from '@nestjs/common'

import { HttpError } from '@/core/http'
import { PUBLIC_STORAGE } from '@/core/storage'
import { DEFAULT_USER_ROLE } from '@/shared/constants/user-roles'
import { normalizeDisplayName } from '@/shared/utils/display-name'

import { decodeAvatarDataUrl } from './user-profiles.avatar'
import { UserProfilesRepository } from './user-profiles.repository'

const logger = new Logger('UserProfilesService')

export interface UserProfilesPort {
  ensureAuthor: (userId: string, displayName?: string) => Promise<void>
  getRole: (userId: string) => Promise<undefined | UserRole>
}

@Injectable()
export class UserProfilesService implements UserProfilesPort {
  constructor(
    @Inject(UserProfilesRepository)
    private readonly repository: UserProfilesRepositoryPort,
    @Inject(PUBLIC_STORAGE)
    private readonly storage: null | PublicStorage,
  ) {}

  // Repeatable so a failed or interrupted setup can be retried safely.
  async completeSetup(
    userId: string,
    request: ProfileSetupRequest,
    displayName?: string,
  ): Promise<MeProfile> {
    let avatarUrl: string | undefined
    let uploadedUrl: string | undefined
    const previous
      = request.avatar === undefined
        ? undefined
        : await this.repository.getByUserId(userId)

    if (request.avatar !== undefined) {
      const storage = this.storage

      if (storage === null) {
        throw storageUnavailable()
      }

      const avatar = decodeAvatarDataUrl(request.avatar)
      const key = `${userId}/${avatar.contentHash}.${avatar.extension}`
      const stored = await storage.put(
        'avatars',
        key,
        avatar.bytes,
        avatar.contentType,
      )

      avatarUrl = stored.url
      uploadedUrl = stored.url
    }

    let profile: UserProfile

    try {
      profile = await this.repository.upsertByUserId(
        userId,
        {
          bio: request.bio,
          ...(avatarUrl === undefined ? {} : { avatarUrl }),
          profileCompletedAt: new Date(),
        },
        displayName,
      )
    }
    catch (error) {
      // Do not leave an orphaned upload behind when the write fails.
      if (uploadedUrl !== undefined) {
        await this.removeStoredAvatar(uploadedUrl)
      }

      throw error
    }

    // The old content-hashed object is no longer referenced by this user.
    const previousAvatarUrl = previous?.avatarUrl ?? undefined

    if (
      uploadedUrl !== undefined
      && previousAvatarUrl !== undefined
      && previousAvatarUrl !== uploadedUrl
    ) {
      const stillUsed = await this.repository
        .isAvatarUrlUsed(previousAvatarUrl)
        .catch(() => true)

      if (!stillUsed) {
        await this.removeStoredAvatar(previousAvatarUrl)
      }
    }

    return toMeProfile(profile)
  }

  async ensureAuthor(userId: string, displayName?: string) {
    await this.repository.ensureAuthor(userId, displayName)
  }

  async getProfile(
    userId: string,
    displayName?: string,
  ): Promise<MeProfile> {
    const profile = await this.repository.getByUserId(userId)
    const name = normalizeDisplayName(displayName)

    if (!profile) {
      return {
        avatarUrl: null,
        bio: null,
        displayName: name ?? null,
        isProfileInitialized: false,
        role: DEFAULT_USER_ROLE,
      }
    }

    return toMeProfile(profile, name)
  }

  async getRole(userId: string) {
    return this.repository.getRole(userId)
  }

  private async removeStoredAvatar(url: string) {
    const storage = this.storage

    if (storage === null) {
      return
    }

    try {
      await storage.remove(url)
    }
    catch {
      logger.warn('Failed to remove an outdated avatar from storage')
    }
  }
}

function storageUnavailable() {
  return new HttpError(
    503,
    ProfileSetupErrorCode.StorageUnavailable,
    'Avatar storage is temporarily unavailable. You can still continue without a photo.',
  )
}

function toMeProfile(
  profile: UserProfile,
  fallbackDisplayName?: string,
): MeProfile {
  return {
    avatarUrl: profile.avatarUrl,
    bio: profile.bio,
    displayName: profile.displayName ?? fallbackDisplayName ?? null,
    isProfileInitialized: profile.profileCompletedAt !== null,
    role: profile.role,
  }
}
