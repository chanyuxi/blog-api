/** Trims, drops empties, and deduplicates tag names case-insensitively, keeping first spelling and order. */
export function dedupeTagNames(tags: string[]): string[] {
  const unique = new Map<string, string>()

  for (const rawTag of tags) {
    const tag = rawTag.trim()

    if (tag === '') {
      continue
    }

    const key = tag.toLowerCase()

    if (!unique.has(key)) {
      unique.set(key, tag)
    }
  }

  return [...unique.values()]
}
