/** Keep the first spelling and order of trimmed, case-insensitive tag names. */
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
