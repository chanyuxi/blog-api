import { authSchema } from '@/db/schema/auth'
import { authorQuotas } from '@/db/schema/author-quotas'
import { entries } from '@/db/schema/entries'
import { entryLikes } from '@/db/schema/entry-likes'
import { entryRenders } from '@/db/schema/entry-renders'
import { profiles } from '@/db/schema/profiles'
import { siteCounters, siteMetricsDaily } from '@/db/schema/site-metrics'
import { entryTags, tags } from '@/db/schema/tags'

export const schema = {
  ...authSchema,
  authorQuotas,
  entries,
  entryLikes,
  entryRenders,
  entryTags,
  profiles,
  siteCounters,
  siteMetricsDaily,
  tags,
}
