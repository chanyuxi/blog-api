import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { encodeWebp } from '@/infra/images/webp'

const options = {
  fit: 'inside',
  maxBytes: 64 * 1024,
  maxEdge: 160,
  maxInputPixels: 320 * 240,
  quality: 80,
} as const

const jpeg = await sharp({
  create: { background: 'orange', channels: 3, height: 240, width: 320 },
}).withMetadata({ orientation: 6 }).jpeg().toBuffer()

describe('WebP image processing', () => {
  it('applies orientation and preserves aspect ratio for uncropped images', async () => {
    const result = await encodeWebp(jpeg, 'image/jpeg', options)
    const metadata = await sharp(result).metadata()

    expect(metadata).toMatchObject({ format: 'webp', height: 160, width: 120 })
    expect(metadata.orientation).toBeUndefined()
    expect(metadata.exif).toBeUndefined()
  })

  it('checks the decoder format against the declared type', async () => {
    await expect(encodeWebp(jpeg, 'image/png', options)).rejects.toThrow('Unexpected image format')
  })

  it('fails when a smaller WebP still cannot meet the configured budget', async () => {
    await expect(encodeWebp(jpeg, 'image/jpeg', { ...options, maxBytes: 1 }))
      .rejects.toThrow('Encoded image exceeds the byte limit')
  })
})
