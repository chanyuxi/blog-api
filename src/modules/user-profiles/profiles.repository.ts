import type { BlogDatabase } from '@/db/index'
import type { UserProfile } from '@/db/schema/app'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'

import { Inject, Injectable } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'

import { DATABASE } from '@/db/database.module'
import { profiles } from '@/db/schema/app'
import { normalizeDisplayName } from '@/shared/profiles/display-name'

export interface UserProfilePatch {
  avatarUrl?: string
  bio?: string
  profileCompletedAt?: Date
}

export interface UserProfilesRepositoryPort {
  ensureAuthor: (userId: string, displayName?: string) => Promise<void>
  getByUserId: (userId: string) => Promise<undefined | UserProfile>
  getRole: (userId: string) => Promise<undefined | UserRole>
  isAvatarUrlUsed: (url: string) => Promise<boolean>
  upsertByUserId: (
    userId: string,
    patch: UserProfilePatch,
    displayName?: string,
  ) => Promise<UserProfile>
}

@Injectable()
export class UserProfilesRepository implements UserProfilesRepositoryPort {
  constructor(@Inject(DATABASE) private readonly db: BlogDatabase) {}

  async ensureAuthor(userId: string, displayName?: string) {
    const name = normalizeDisplayName(displayName)

    if (name === undefined) {
      await this.db
        .insert(profiles)
        .values({ userId })
        .onConflictDoNothing({ target: profiles.userId })

      return
    }

    await this.db
      .insert(profiles)
      .values({ displayName: name, userId })
      .onConflictDoUpdate({
        set: {
          displayName: sql`coalesce(${profiles.displayName}, ${name})`,
        },
        target: profiles.userId,
      })
  }

  async getByUserId(userId: string) {
    const [profile] = await this.db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1)

    return profile
  }

  async getRole(userId: string) {
    const [profile] = await this.db
      .select({ role: profiles.role })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1)

    return profile?.role
  }

  async isAvatarUrlUsed(url: string) {
    const [profile] = await this.db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.avatarUrl, url))
      .limit(1)

    return profile !== undefined
  }

  async upsertByUserId(
    userId: string,
    patch: UserProfilePatch,
    displayName?: string,
  ) {
    const name = normalizeDisplayName(displayName)

    // The conflict update only touches patched columns, so an absent
    // `avatarUrl` never wipes an existing one; the auth name only fills an
    // empty display name and never overwrites a chosen one.
    const [upserted] = await this.db
      .insert(profiles)
      .values({
        userId,
        ...(name === undefined ? {} : { displayName: name }),
        ...patch,
      })
      .onConflictDoUpdate({
        set: {
          ...patch,
          ...(name === undefined
            ? {}
            : {
                displayName: sql`coalesce(${profiles.displayName}, ${name})`,
              }),
        },
        target: profiles.userId,
      })
      .returning()

    if (!upserted) {
      throw new Error('The database did not return the user profile')
    }

    return upserted
  }
}
