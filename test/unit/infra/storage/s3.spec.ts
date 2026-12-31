import type { AppConfig } from '@/core/config/env'

import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { ConfigService } from '@nestjs/config'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import { createPublicStorage } from '@/infra/storage/s3'

const { configure, send } = vi.hoisted(() => ({
  configure: vi.fn(),
  send: vi.fn<(command: DeleteObjectCommand | PutObjectCommand) => Promise<void>>(),
}))

vi.mock('@aws-sdk/client-s3', async importOriginal => ({
  ...await importOriginal<typeof import('@aws-sdk/client-s3')>(),
  S3Client: class {
    send = send

    constructor(options: unknown) {
      configure(options)
    }
  },
}))

const settings = {
  S3_ACCESS_KEY_ID: 'test-id',
  S3_BUCKET: 'blog-assets',
  S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
  S3_PUBLIC_URL: 'https://static.chanyuxi.top',
  S3_REGION: 'auto',
  S3_SECRET_ACCESS_KEY: 'test-secret',
}

afterEach(() => {
  vi.unstubAllEnvs()
  configure.mockReset()
  send.mockReset()
})

describe('S3 public storage', () => {
  it('does not initialize a client with absent or pending keys', () => {
    vi.stubEnv('S3_ACCESS_KEY_ID', undefined)
    vi.stubEnv('S3_SECRET_ACCESS_KEY', undefined)

    expect(createPublicStorage(new ConfigService<AppConfig, true>())).toBeNull()
    expect(createPublicStorage(new ConfigService<AppConfig, true>({
      ...settings,
      S3_ACCESS_KEY_ID: '',
      S3_SECRET_ACCESS_KEY: '',
    }))).toBeNull()

    expect(configure).not.toHaveBeenCalled()
  })

  it.each(['avatars', 'covers', 'posts', 'common'] as const)('writes %s images to one bucket and returns the CDN URL', async (prefix) => {
    const storage = createPublicStorage(new ConfigService<AppConfig, true>(settings))

    assert.isNotNull(storage)
    expect(configure).toHaveBeenCalledWith(expect.objectContaining({
      credentials: { accessKeyId: 'test-id', secretAccessKey: 'test-secret' },
      endpoint: settings.S3_ENDPOINT,
      forcePathStyle: true,
      region: 'auto',
    }))

    const bytes = new Uint8Array([1, 2, 3])
    const key = `${prefix}/user-1/hash.png`
    const stored = await storage.put(prefix, 'user-1/hash.png', bytes, 'image/png')

    expect(stored).toEqual({
      key,
      url: `https://static.chanyuxi.top/${key}`,
    })

    expect(send).toHaveBeenCalledWith(expect.any(PutObjectCommand))
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Body: bytes,
      Bucket: 'blog-assets',
      CacheControl: 'public, max-age=31536000, immutable',
      ContentType: 'image/png',
      Key: key,
    })

    await storage.remove(prefix, stored.url)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith(expect.any(DeleteObjectCommand))
    expect(send.mock.calls[1]?.[0].input).toEqual({ Bucket: 'blog-assets', Key: key })
  })

  it('ignores URLs outside the CDN prefix and rejects non-canonical keys', async () => {
    const storage = createPublicStorage(new ConfigService<AppConfig, true>(settings))

    assert.isNotNull(storage)
    await storage.remove('avatars', `${settings.S3_ENDPOINT}/avatars/file.png`)
    await storage.remove('avatars', `${settings.S3_PUBLIC_URL}.example.com/avatars/file.png`)
    await storage.remove('avatars', `${settings.S3_PUBLIC_URL}/posts/file.png`)

    for (const path of ['', '../covers/file.png', '%2e%2e/file', '/file', 'file?x', 'file#x']) {
      await storage.remove('avatars', `${settings.S3_PUBLIC_URL}/avatars/${path}`)
      await expect(storage.put('avatars', path, new Uint8Array(), 'image/png'))
        .rejects.toThrow('Invalid public image key')
    }

    expect(send).not.toHaveBeenCalled()
  })
})
