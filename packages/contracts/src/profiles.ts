import { USER_ROLES, verifiedUserSchema } from '@chanyuxi/blog-contracts/auth'
import { z } from 'zod'

// Shared limits for the user profile and the Profile Setup flow.
export const MAX_PROFILE_BIO_LENGTH = 500

// The avatar travels as a base64 data URL, so the encoded length is what the
// contract bounds (~2 MB of decoded image bytes plus the base64 expansion).
export const MAX_PROFILE_AVATAR_ENCODED_LENGTH = 2_800_000

export const MAX_PROFILE_AVATAR_BYTES = 2 * 1024 * 1024

export const PROFILE_AVATAR_MIME_TYPES = [
  'image/webp',
  'image/png',
  'image/jpeg',
] as const

export type ProfileAvatarMimeType = (typeof PROFILE_AVATAR_MIME_TYPES)[number]

// The app-owned profile view attached to the current user.
export const meProfileSchema = z.object({
  avatarUrl: z.string().nullable(),
  bio: z.string().nullable(),
  displayName: z.string().nullable(),
  /** False until the user submits the Profile Setup form. */
  isProfileInitialized: z.boolean(),
  /** App-owned authorization role, never client-editable metadata. */
  role: z.enum(USER_ROLES),
})

export const meSchema = verifiedUserSchema.extend({
  profile: meProfileSchema,
})

export const profileSetupRequestSchema = z.object({
  /** Optional base64 image data URL for the new avatar. */
  avatar: z
    .string()
    .startsWith('data:image/')
    .max(MAX_PROFILE_AVATAR_ENCODED_LENGTH)
    .optional(),
  bio: z.string().trim().min(1).max(MAX_PROFILE_BIO_LENGTH),
})

export type Me = z.infer<typeof meSchema>
export type MeProfile = z.infer<typeof meProfileSchema>
export type ProfileSetupRequest = z.infer<typeof profileSetupRequestSchema>
