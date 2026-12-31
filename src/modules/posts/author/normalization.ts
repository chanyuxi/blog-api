import { cleanHashtag, hashtagKey } from '@chanyuxi/blog-contracts/posts'

export function normalizeDescription(value: null | string | undefined) {
  const description = value?.trim() ?? ''

  return description || null
}

export function normalizeHashtags(values: string[] = []): string[] {
  const names = new Map<string, string>()

  for (const value of values) {
    const name = cleanHashtag(value)
    const key = hashtagKey(name)

    if (!names.has(key)) {
      names.set(key, name)
    }
  }

  return [...names.values()]
}
