import { z } from 'zod'

export const MAX_SITE_LIKES_INCREMENT = 1_000

export const incrementSiteLikesRequestSchema = z.object({
  /** Positive number of likes to add; this endpoint never decrements. */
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
  /** Total site likes, including pending buffered increments when enabled. */
  likes: z.number().int().nonnegative(),
  /** Number of published, non-deleted posts. */
  posts: z.number().int().nonnegative(),
  /** Number of registered users. */
  users: z.number().int().nonnegative(),
  /** Total page views, including pending buffered increments when enabled. */
  views: z.number().int().nonnegative(),
})

export const siteViewsSchema = z.object({
  /** Total page views, including pending buffered increments when enabled. */
  views: z.number().int().nonnegative(),
})

export type SiteStats = z.infer<typeof siteStatsSchema>
export type SiteViews = z.infer<typeof siteViewsSchema>
