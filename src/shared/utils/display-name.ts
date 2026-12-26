export function normalizeDisplayName(value?: string) {
  const trimmed = value?.trim()

  return trimmed === undefined || trimmed === ''
    ? undefined
    : trimmed
}
