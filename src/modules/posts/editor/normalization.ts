import { MAX_POST_TAGS } from '@chanyuxi/blog-contracts/posts'

import { dedupeTagNames } from '@/shared/content/tags'

export function normalizeDescription(value: null | string | undefined) {
  const description = value?.trim() ?? ''

  return description || null
}

export function normalizeTags(tags: string[] | undefined) {
  if (!tags) {
    return []
  }

  return dedupeTagNames(tags).slice(0, MAX_POST_TAGS)
}
