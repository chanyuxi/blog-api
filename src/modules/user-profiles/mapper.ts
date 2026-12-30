import type { UserProfile } from '@/db/schema/app'
import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { Me, MeProfile } from '@chanyuxi/blog-contracts/profiles'

export function toMe(user: VerifiedUser, profile: MeProfile): Me {
  return { email: user.email, id: user.id, name: user.name, profile }
}

export function toMeProfile(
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
