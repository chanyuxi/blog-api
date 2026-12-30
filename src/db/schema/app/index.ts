import { commentLikes } from './comment-likes'
import { entries } from './entries'
import { entryComments } from './entry-comments'
import { entryLikes } from './entry-likes'
import { entryRenders } from './entry-renders'
import { profiles } from './profiles'
import { siteCounters, siteMetricsDaily } from './site-metrics'
import { entryTags, tags } from './tags'

export { commentLikes } from './comment-likes'
export { entries, entryKind, entryStatus } from './entries'
export type { Entry, Post } from './entries'
export { entryComments } from './entry-comments'
export type { EntryComment } from './entry-comments'
export { entryLikes } from './entry-likes'
export type { EntryLike } from './entry-likes'
export { entryRenders } from './entry-renders'
export type { EntryRender } from './entry-renders'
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
export { entryTags, tags } from './tags'
export type { EntryTag, Tag } from './tags'

export const appSchema = {
  commentLikes,
  entries,
  entryComments,
  entryLikes,
  entryRenders,
  entryTags,
  profiles,
  siteCounters,
  siteMetricsDaily,
  tags,
}
