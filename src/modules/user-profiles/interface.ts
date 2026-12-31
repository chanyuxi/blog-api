import type { UserProfile } from '@/db/schema/app'
import type { UserRole } from '@chanyuxi/blog-contracts/auth'

export interface DecodedAvatar {
  bytes: Uint8Array
  contentHash: string
  contentType: 'image/webp'
  extension: 'webp'
}

export interface UserProfilePatch {
  avatarUrl?: string
  bio?: string
  profileCompletedAt?: Date
}

export interface UserProfilesPort {
  /** Return the stored role or undefined when the user has no profile. */
  getRole: (userId: string) => Promise<undefined | UserRole>
}

export interface UserProfilesRepositoryPort extends UserProfilesPort {
  /** Load the profile created at registration. Missing rows indicate inconsistent data. */
  getByUserId: (userId: string) => Promise<UserProfile>

  /** Check all profiles before removing an old avatar from storage. */
  isAvatarUrlUsed: (url: string) => Promise<boolean>

  /** Patch supplied fields and fill a missing name from the login. */
  updateByUserId: (
    userId: string,
    patch: UserProfilePatch,
    displayName?: string,
  ) => Promise<UserProfile>
}
