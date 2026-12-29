import type { UserProfilesRepositoryPort } from './profiles.repository'
import type { UserProfile } from '@/db/schema/app'
import type { PublicStorage } from '@/infra/storage/public-storage'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'
import type {
  MeProfile,
  ProfileSetupRequest,
} from '@chanyuxi/blog-contracts/profiles'

import { Inject, Injectable } from '@nestjs/common'

import { PUBLIC_STORAGE } from '@/infra/storage/public-storage'
import { normalizeDisplayName } from '@/shared/profiles/display-name'
import { DEFAULT_USER_ROLE } from '@/shared/profiles/roles'

import {
  removeAvatar,
  removeUnusedAvatar,
  uploadAvatar,
} from './avatar/storage'
import { UserProfilesRepository } from './profiles.repository'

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
    const save = (avatarUrl?: string) =>
      this.repository.upsertByUserId(
        userId,
        {
          bio: request.bio,
          ...(avatarUrl === undefined ? {} : { avatarUrl }),
          profileCompletedAt: new Date(),
        },
        displayName,
      )

    if (request.avatar === undefined) {
      return toMeProfile(await save())
    }

    const previous = await this.repository.getByUserId(userId)
    const url = await uploadAvatar(this.storage, userId, request.avatar)
    let profile: UserProfile

    try {
      profile = await save(url)
    }
    catch (error) {
      await removeAvatar(this.storage, url)
      throw error
    }

    const oldUrl = previous?.avatarUrl

    if (oldUrl != null && oldUrl !== url) {
      await removeUnusedAvatar(this.storage, this.repository, oldUrl)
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
