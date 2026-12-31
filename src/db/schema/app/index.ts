import { categories } from './categories'
import { commentBoosts } from './comment-boosts'
import { commentLikes } from './comment-likes'
import { entries } from './entries'
import { entryBoosts } from './entry-boosts'
import { entryComments } from './entry-comments'
import { entryLikes } from './entry-likes'
import { entryRenders } from './entry-renders'
import { entryHashtags, hashtags } from './hashtags'
import { profiles } from './profiles'
import { siteCounters, siteMetricsDaily } from './site-metrics'

export { categories } from './categories'
export { commentBoosts } from './comment-boosts'
export { commentLikes } from './comment-likes'
export { entries, entryKind, entryStatus } from './entries'
export type { Entry, Post } from './entries'
export { entryBoosts } from './entry-boosts'
export { entryComments } from './entry-comments'
export type { EntryComment } from './entry-comments'
export { entryLikes } from './entry-likes'
export type { EntryLike } from './entry-likes'
export { entryRenders } from './entry-renders'
export type { EntryRender } from './entry-renders'
export { entryHashtags, hashtags } from './hashtags'
export type { EntryHashtag, Hashtag } from './hashtags'
export { profiles, userRole } from './profiles'
export type { UserProfile } from './profiles'
export { app } from './schema'
export {
  SITE_COUNTER_NAMES,
  siteCounters,
  siteMetricsDaily,
} from './site-metrics'
export type {
  SiteCounter,
  SiteCounterName,
  SiteMetricsDaily,
} from './site-metrics'

export const appSchema = {
  categories,
  commentBoosts,
  commentLikes,
  entries,
  entryBoosts,
  entryComments,
  entryHashtags,
  entryLikes,
  entryRenders,
  hashtags,
  profiles,
  siteCounters,
  siteMetricsDaily,
}
