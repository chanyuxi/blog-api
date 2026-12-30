import type { AuthorPostsRepositoryPort } from '@/modules/posts/interface'
import type { UserProfilesPort } from '@/modules/user-profiles/interface'

import { vi } from 'vitest'

import { AuthorPostsService } from '@/modules/posts/services/author'

export function createProfiles(): UserProfilesPort {
  return {
    getRole: vi.fn(),
  }
}

export function createRepository(
  overrides: Partial<AuthorPostsRepositoryPort> = {},
): AuthorPostsRepositoryPort {
  return {
    create: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
    getById: vi.fn(),
    listByAuthor: vi.fn().mockResolvedValue([]),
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
