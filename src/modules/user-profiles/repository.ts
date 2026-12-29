import type { UserProfilePatch, UserProfilesRepositoryPort } from './interface'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'
import { normalizeDisplayName } from '@/shared/profiles/display-name'

import { updateProfile } from './sql/mutations'
import { selectAvatarOwner, selectProfile, selectRole } from './sql/queries'

@Injectable()
export class UserProfilesRepository implements UserProfilesRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  async getByUserId(userId: string) {
    const [profile] = await selectProfile(this.database, userId)

    if (!profile) {
      throw new Error('User profile missing after registration')
    }

    return profile
  }

  async getRole(userId: string) {
    const [profile] = await selectRole(this.database, userId)

    return profile?.role
  }

  async isAvatarUrlUsed(url: string) {
    const [profile] = await selectAvatarOwner(this.database, url)

    return profile !== undefined
  }

  async updateByUserId(
    userId: string,
    patch: UserProfilePatch,
    displayName?: string,
  ) {
    const name = normalizeDisplayName(displayName)
    const [updated] = await updateProfile(this.database, userId, patch, name)

    if (!updated) {
      throw new Error('The database did not return the user profile')
    }

    return updated
  }
}
