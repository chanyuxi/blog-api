import { z } from 'zod'

/** Ordered authorization roles; owner is the highest level and unique per deployment. */
export const USER_ROLES = ['user', 'admin', 'owner'] as const

export type UserRole = (typeof USER_ROLES)[number]

/** Minimal authenticated user fields required by protected endpoints. */
export const verifiedUserSchema = z.object({
  email: z.string(),
  /** Better Auth user UUID. */
  id: z.string(),
  name: z.string(),
})

export type VerifiedUser = z.infer<typeof verifiedUserSchema>
