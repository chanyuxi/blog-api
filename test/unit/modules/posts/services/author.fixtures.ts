import type { AuthorPostsRepositoryPort } from '@/modules/posts/types'
import type { UserProfilesPort } from '@/modules/user-profiles/profiles.service'

import { vi } from 'vitest'

import { AuthorPostsService } from '@/modules/posts/services/author.service'

export function createProfiles(): UserProfilesPort {
  return {
    ensureAuthor: vi.fn().mockResolvedValue(undefined),
    getRole: vi.fn(),
  }
}

export function createRepository(
  overrides: Partial<AuthorPostsRepositoryPort> = {},
): AuthorPostsRepositoryPort {
  return {
    create: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
    findExistingSlugs: vi.fn().mockResolvedValue([]),
    getById: vi.fn(),
    listByAuthor: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    publish: vi.fn(),
    update: vi.fn(),
    ...overrides,
  }
}

export function createService(
  repository: AuthorPostsRepositoryPort,
  profiles: UserProfilesPort = createProfiles(),
) {
  return new AuthorPostsService(repository, profiles)
}

export function uniqueViolation() {
  return Object.assign(new Error('duplicate key'), {
    code: '23505',
    constraint: 'entries_slug_unique',
  })
}
