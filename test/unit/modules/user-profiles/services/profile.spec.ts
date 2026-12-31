import type { UserProfile } from '@/db/schema/app'
import type { PublicStorage } from '@/infra/storage/interface'
import type { UserProfilesRepositoryPort } from '@/modules/user-profiles/interface'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'

import { UserProfilesService } from '@/modules/user-profiles/services/profile'

const png = await sharp({
  create: { background: 'red', channels: 3, height: 10, width: 10 },
}).png().toBuffer()
const avatar = `data:image/png;base64,${png.toString('base64')}`

function createRepository(
  overrides: Partial<UserProfilesRepositoryPort> = {},
): UserProfilesRepositoryPort {
  return {
    getByUserId: vi.fn().mockResolvedValue(makeProfile()),
    getRole: vi.fn(),
    isAvatarUrlUsed: vi.fn().mockResolvedValue(false),
    updateByUserId: vi.fn().mockResolvedValue(makeProfile()),
    ...overrides,
  }
}

function createStorage(overrides: Partial<PublicStorage> = {}): PublicStorage {
  return {
    put: vi.fn().mockResolvedValue({
      key: 'key',
      url: 'https://storage.example/avatars/user-1/hash.webp',
    }),
    remove: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    avatarUrl: null,
    bio: 'Bio',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    displayName: 'Author',
    profileCompletedAt: new Date('2026-01-01T00:00:00.000Z'),
    role: 'user',
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    userId: 'user-1',
    ...overrides,
  }
}

describe('user profile service', () => {
  it('leaves the profile created at registration uninitialized until setup', async () => {
    const repository = createRepository({
      getByUserId: vi.fn().mockResolvedValue(makeProfile({
        bio: null,
        profileCompletedAt: null,
      })),
    })
    const service = new UserProfilesService(repository, null)

    const result = await service.getProfile('user-1', ' Auth Name ')

    expect(result).toEqual({
      avatarUrl: null,
      bio: null,
      displayName: 'Author',
      isProfileInitialized: false,
      role: 'user',
    })

    expect(repository.getByUserId).toHaveBeenCalledWith('user-1')
    expect(repository.updateByUserId).not.toHaveBeenCalled()
  })

  it('falls back to the auth display name when the stored one is empty', async () => {
    const repository = createRepository({
      getByUserId: vi.fn().mockResolvedValue(makeProfile({ displayName: null })),
    })
    const service = new UserProfilesService(repository, null)

    await expect(
      service.getProfile('user-1', 'Auth Name'),
    ).resolves.toMatchObject({ displayName: 'Auth Name' })
  })

  it('allows profile setup without an avatar when storage is disabled', async () => {
    const repository = createRepository()
    const service = new UserProfilesService(repository, null)

    await service.completeSetup('user-1', { bio: 'Bio' }, 'Auth Name')

    const call = vi.mocked(repository.updateByUserId).mock.calls[0]

    expect(call?.[0]).toBe('user-1')
    expect(call?.[1].bio).toBe('Bio')
    expect(call?.[1].profileCompletedAt).toBeInstanceOf(Date)
    expect(call?.[2]).toBe('Auth Name')
  })

  it('rejects avatar uploads when storage is not configured', async () => {
    const repository = createRepository()
    const service = new UserProfilesService(repository, null)

    await expect(
      service.completeSetup('user-1', { avatar, bio: 'Bio' }),
    ).rejects.toMatchObject({
      code: ApiErrorCode.ServiceUnavailable,
      fields: [{ code: ApiErrorCode.ServiceUnavailable, path: 'avatar' }],
      status: 503,
    })

    expect(repository.updateByUserId).not.toHaveBeenCalled()
  })

  it('uploads the avatar and removes the previous object after saving', async () => {
    const repository = createRepository({
      getByUserId: vi
        .fn()
        .mockResolvedValue(
          makeProfile({ avatarUrl: 'https://storage.example/avatars/old.png' }),
        ),
    })
    const storage = createStorage()
    const service = new UserProfilesService(repository, storage)

    await service.completeSetup('user-1', { avatar, bio: 'Bio' })

    expect(storage.put).toHaveBeenCalledWith(
      'avatars',
      expect.stringMatching(/^user-1\/[0-9a-f]{16}\.webp$/),
      expect.any(Uint8Array),
      'image/webp',
    )

    expect(repository.isAvatarUrlUsed).toHaveBeenCalledWith(
      'https://storage.example/avatars/old.png',
    )

    expect(storage.remove).toHaveBeenCalledWith(
      'avatars',
      'https://storage.example/avatars/old.png',
    )
  })

  it('does not delete a previous avatar that is still referenced', async () => {
    const repository = createRepository({
      getByUserId: vi
        .fn()
        .mockResolvedValue(
          makeProfile({ avatarUrl: 'https://storage.example/avatars/old.png' }),
        ),
      isAvatarUrlUsed: vi.fn().mockResolvedValue(true),
    })
    const storage = createStorage()
    const service = new UserProfilesService(repository, storage)

    await service.completeSetup('user-1', { avatar, bio: 'Bio' })

    expect(storage.remove).not.toHaveBeenCalled()
  })

  it('cleans up the new upload when the database write fails', async () => {
    const repository = createRepository({
      updateByUserId: vi.fn().mockRejectedValue(new Error('database down')),
    })
    const storage = createStorage()
    const service = new UserProfilesService(repository, storage)

    await expect(
      service.completeSetup('user-1', { avatar, bio: 'Bio' }),
    ).rejects.toThrow('database down')

    expect(storage.remove).toHaveBeenCalledWith(
      'avatars',
      'https://storage.example/avatars/user-1/hash.webp',
    )
  })

  it('keeps the current image if saving a repeat upload fails', async () => {
    const repository = createRepository({
      getByUserId: vi.fn().mockResolvedValue(makeProfile({
        avatarUrl: 'https://storage.example/avatars/user-1/hash.webp',
      })),
      updateByUserId: vi.fn().mockRejectedValue(new Error('database down')),
    })
    const storage = createStorage()
    const service = new UserProfilesService(repository, storage)

    await expect(service.completeSetup('user-1', { avatar, bio: 'Bio' }))
      .rejects.toThrow('database down')

    expect(storage.remove).not.toHaveBeenCalled()
  })

  it('rejects a truncated photo before writing an object or updating the profile', async () => {
    const repository = createRepository()
    const storage = createStorage()
    const service = new UserProfilesService(repository, storage)

    await expect(service.completeSetup('user-1', {
      avatar: 'data:image/png;base64,iVBORw0KGgo=',
      bio: 'Bio',
    })).rejects.toMatchObject({ status: 400 })

    expect(storage.put).not.toHaveBeenCalled()
    expect(repository.updateByUserId).not.toHaveBeenCalled()
  })
})
