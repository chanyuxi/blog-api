import { z } from 'zod'

/** PostgreSQL char_length also counts code points, including emoji modifiers. */
export function countCodePoints(value: string): number {
  return Array.from(value).length
}

// Reject controls, line separators and unpaired surrogates before trimming.
export const singleLineSchema = z.string().regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}]*$/u)

export const postAuthorSchema = z.object({
  avatarUrl: z.string().nullable(),
  displayName: z.string().nullable(),
  id: z.string(),
})

export const MAX_BOOST_BODY_LENGTH = 16
export const MAX_BOOSTS_PER_TARGET = 300
export const POST_BOOST_PREVIEW_SIZE = 8
export const COMMENT_BOOST_PREVIEW_SIZE = 3

export const boostIdSchema = z.uuid().toLowerCase()
export const boostBodySchema = singleLineSchema.trim().min(1)
  .refine(value => countCodePoints(value) <= MAX_BOOST_BODY_LENGTH)

export const boostSchema = z.object({
  author: postAuthorSchema,
  body: boostBodySchema,
  createdAt: z.iso.datetime(),
  id: boostIdSchema,
  updatedAt: z.iso.datetime(),
})

export const boostPreviewSchema = z.object({
  boostCount: z.int().nonnegative(),
  boostPreview: z.array(boostSchema),
  boostsNextCursor: z.string().nullable(),
})

export type Boost = z.infer<typeof boostSchema>
export type BoostPreview = z.infer<typeof boostPreviewSchema>
export type PostAuthor = z.infer<typeof postAuthorSchema>
