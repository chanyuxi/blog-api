import type { AppConfig } from '@/core/config/env'

import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { ConfigService } from '@nestjs/config'
import { afterEach, assert, describe, expect, it, vi } from 'vitest'

import { createPublicStorage } from '@/infra/storage/s3'

const send = vi.hoisted(() =>
  vi.fn<(command: DeleteObjectCommand | PutObjectCommand) => Promise<void>>(),
)

vi.mock('@aws-sdk/client-s3', async importOriginal => ({
  ...await importOriginal<typeof import('@aws-sdk/client-s3')>(),
  S3Client: class {
    send = send
  },
}))

afterEach(() => {
  vi.unstubAllEnvs()
  send.mockReset()
})

describe('S3 public storage', () => {
  it('provides null when storage is disabled', () => {
    vi.stubEnv('STORAGE_ENDPOINT', undefined)

    expect(createPublicStorage(new ConfigService<AppConfig, true>())).toBeNull()
  })

  it('uploads avatars and only deletes objects under the public bucket', async () => {
    const config = new ConfigService<AppConfig, true>({
      STORAGE_ACCESS_KEY_ID: 'test-id',
      STORAGE_ENDPOINT: 'https://storage.example.com/',
      STORAGE_REGION: 'test',
      STORAGE_SECRET_ACCESS_KEY: 'test-secret',
    })
    const storage = createPublicStorage(config)

    assert.isNotNull(storage)

    const bytes = new Uint8Array([1, 2, 3])
    const key = 'user-1/avatar.png'
    const stored = await storage.put('avatars', key, bytes, 'image/png')

    expect(stored).toEqual({
      key,
      url: 'https://storage.example.com/avatars/user-1/avatar.png',
    })

    expect(send).toHaveBeenCalledWith(expect.any(PutObjectCommand))
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Body: bytes,
      Bucket: 'avatars',
      ContentType: 'image/png',
      Key: key,
    })

    await storage.remove('https://other.example.com/avatars/file.png')
    await storage.remove('https://storage.example.com/private/file.png')
    await storage.remove('https://storage.example.com/avatars/')
    expect(send).toHaveBeenCalledTimes(1)

    await storage.remove(stored.url)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith(expect.any(DeleteObjectCommand))
    expect(send.mock.calls[1]?.[0].input).toEqual({ Bucket: 'avatars', Key: key })
  })
})
