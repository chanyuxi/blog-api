import { z } from 'zod'

export const USER_ROLES = ['user', 'admin', 'owner'] as const

export type UserRole = (typeof USER_ROLES)[number]

export const AuthErrorCode = {
  Unauthenticated: 'UNAUTHENTICATED',
} as const

export const verifiedUserSchema = z.object({
  email: z.string(),
  id: z.string(),
  name: z.string(),
})

export type VerifiedUser = z.infer<typeof verifiedUserSchema>
