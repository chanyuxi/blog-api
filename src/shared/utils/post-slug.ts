import { POST_SLUG_MAX_LENGTH } from '@chanyuxi/blog-contracts/posts'

/** Keep generated suffixes inside the same UTF-16 length limit as the request schema. */
export function suffixPostSlug(slug: string, suffix: string) {
  const base = fitSlug(slug, suffix.length + 1)

  return [base, suffix].join('-')
}

/** Preserve Unicode letters and collapse punctuation into URL separators. */
export function toPostSlug(value: string) {
  const normalized = value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-/, '')

  return fitSlug(normalized) || 'post'
}

function fitSlug(value: string, reserved = 0) {
  // Iterating code points keeps supplementary characters intact at the cutoff.
  let result = ''

  for (const character of value) {
    if (result.length + character.length + reserved > POST_SLUG_MAX_LENGTH) {
      break
    }

    result += character
  }

  return result.replace(/-$/, '')
}
