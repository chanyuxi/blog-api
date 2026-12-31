import type { UserProfilesPort, UserProfilesRepositoryPort } from '../interface'
import type { UserProfile } from '@/db/schema/app'
import type { PublicStorage } from '@/infra/storage/interface'
import type {
  MeProfile,
  ProfileSetupRequest,
} from '@chanyuxi/blog-contracts/profiles'

import { Inject, Injectable } from '@nestjs/common'

import { PUBLIC_STORAGE_TOKEN } from '@/infra/storage/public-storage'

import {
  removeAvatar,
  removeUnusedAvatar,
  uploadAvatar,
} from '../avatar/storage'
import { normalizeDisplayName } from '../display-name'
import { toMeProfile } from '../mapper'
import { UserProfilesRepository } from '../repository/repository'

@Injectable()
export class UserProfilesService implements UserProfilesPort {
  constructor(
    @Inject(UserProfilesRepository)
    private readonly userProfilesRepository: UserProfilesRepositoryPort,
    @Inject(PUBLIC_STORAGE_TOKEN)
    private readonly publicStorage: null | PublicStorage,
  ) {}

  // Repeatable so a failed or interrupted setup can be retried safely.
  async completeSetup(
    userId: string,
    request: ProfileSetupRequest,
    displayName?: string,
  ): Promise<MeProfile> {
    const save = (avatarUrl?: string) =>
      this.userProfilesRepository.updateByUserId(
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

    const previous = await this.userProfilesRepository.getByUserId(userId)
    const url = await uploadAvatar(this.publicStorage, userId, request.avatar)
    let profile: UserProfile

    try {
      profile = await save(url)
    }
    catch (error) {
      if (url !== previous.avatarUrl) {
        await removeAvatar(this.publicStorage, url)
      }

      throw error
    }

    const oldUrl = previous.avatarUrl

    if (oldUrl != null && oldUrl !== url) {
      await removeUnusedAvatar(
        this.publicStorage,
        this.userProfilesRepository,
        oldUrl,
      )
    }

    return toMeProfile(profile)
  }

  async getProfile(
    userId: string,
    displayName?: string,
  ): Promise<MeProfile> {
    const profile = await this.userProfilesRepository.getByUserId(userId)

    return toMeProfile(profile, normalizeDisplayName(displayName))
  }

  async getRole(userId: string) {
    return this.userProfilesRepository.getRole(userId)
  }
}
