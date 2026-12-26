import { z } from 'zod'

export const MAX_SITE_LIKES_INCREMENT = 1_000

export const SiteLikesErrorCode = {
  InvalidIncrement: 'INVALID_INCREMENT',
} as const

export const incrementSiteLikesRequestSchema = z.object({
  increment: z.number().int().min(1).max(MAX_SITE_LIKES_INCREMENT),
})

export const siteLikesSchema = z.object({
  likes: z.number().int().nonnegative(),
})

export type IncrementSiteLikesRequest = z.infer<
  typeof incrementSiteLikesRequestSchema
>

export type SiteLikes = z.infer<typeof siteLikesSchema>

export const siteStatsSchema = z.object({
  likes: z.number().int().nonnegative(),
  posts: z.number().int().nonnegative(),
  users: z.number().int().nonnegative(),
  views: z.number().int().nonnegative(),
})

export const siteViewsSchema = z.object({
  views: z.number().int().nonnegative(),
})

export type SiteStats = z.infer<typeof siteStatsSchema>
export type SiteViews = z.infer<typeof siteViewsSchema>
