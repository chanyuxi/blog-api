import type { AuthorPostsRepositoryPort } from '../types'

import { randomUUID } from 'node:crypto'

import { suffixPostSlug, toPostSlug } from '@/shared/content/slug'

import { MAX_SLUG_ATTEMPTS } from '../limits'

const SLUG_UNIQUE_CONSTRAINT = 'entries_slug_unique'

// A matching slug would shadow a static route under /post.
const RESERVED_POST_SLUGS = new Set(['editor', 'entrance', 'mine'])

export function isSlugConflict(error: unknown) {
  // Drizzle wraps driver failures in DrizzleQueryError, so the
  // PostgreSQL code lives somewhere on the cause chain.
  let current: unknown = error

  while (typeof current === 'object' && current !== null) {
    const candidate = current as {
      cause?: unknown
      code?: unknown
      constraint?: unknown
    }

    if (
      candidate.code === '23505'
      && candidate.constraint === SLUG_UNIQUE_CONSTRAINT
    ) {
      return true
    }

    current = candidate.cause
  }

  return false
}

export function randomizeSlug(slug: string) {
  return suffixPostSlug(slug, randomUUID().slice(0, 8))
}

export async function resolveSlug(
  repository: Pick<AuthorPostsRepositoryPort, 'findExistingSlugs'>,
  base: string,
  excludeId?: string,
) {
  const requested = toPostSlug(base)
  const root = RESERVED_POST_SLUGS.has(requested)
    ? `${requested}-post`
    : requested

  // Ask once which of the finite candidates already exist, then pick the
  // first free one; a prefix query could hide the exact matches behind
  // longer slugs.
  const candidates = [root]

  for (let attempt = 2; attempt <= MAX_SLUG_ATTEMPTS; attempt += 1) {
    candidates.push(suffixPostSlug(root, String(attempt)))
  }

  const taken = new Set(
    await repository.findExistingSlugs(candidates, excludeId),
  )
  const free = candidates.find(candidate => !taken.has(candidate))

  return free ?? randomizeSlug(root)
}
