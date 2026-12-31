import { Buffer } from 'node:buffer'
import { createHash, randomBytes } from 'node:crypto'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { MAX_PROFILE_AVATAR_BYTES } from '@chanyuxi/blog-contracts/profiles'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { decodeAvatarDataUrl } from '@/modules/user-profiles/avatar/decode'

const invalid = {
  code: ApiErrorCode.InvalidRequest,
  fields: [{ code: ApiErrorCode.InvalidRequest, path: 'avatar' }],
  status: 400,
}

function dataUrl(bytes: Buffer, format = 'png') {
  return `data:image/${format};base64,${bytes.toString('base64')}`
}

function photo(width: number, height: number) {
  return sharp({ create: { background: 'teal', channels: 3, height, width } })
}

describe('decodeAvatarDataUrl', () => {
  it.each(['png', 'jpeg', 'webp'] as const)('converts %s to a bounded square and hashes the stored bytes', async (format) => {
    const input = await photo(1280, 960).withExif({
      IFD0: { Artist: 'Test camera' },
    }).toFormat(format).toBuffer()
    const result = await decodeAvatarDataUrl(dataUrl(input, format))
    const metadata = await sharp(result.bytes).metadata()

    expect(result.contentType).toBe('image/webp')
    expect(result.extension).toBe('webp')
    expect(result.contentHash).toBe(createHash('sha256').update(result.bytes).digest('hex').slice(0, 16))
    expect(metadata).toMatchObject({ format: 'webp', height: 512, width: 512 })
    expect(metadata.exif).toBeUndefined()
    expect(result.bytes.byteLength).toBeLessThanOrEqual(256 * 1024)
  })

  it('does not enlarge a small image', async () => {
    const result = await decodeAvatarDataUrl(dataUrl(await photo(48, 100).png().toBuffer()))

    expect(await sharp(result.bytes).metadata()).toMatchObject({ height: 48, width: 48 })
  })

  it('reduces the dimensions if the transparent WebP still exceeds the byte budget', async () => {
    const pixels = randomBytes(512 * 512 * 4)
    const source = await sharp(pixels, {
      raw: { channels: 4, height: 512, width: 512 },
    }).png().toBuffer()
    const result = await decodeAvatarDataUrl(dataUrl(source))

    expect(await sharp(result.bytes).metadata()).toMatchObject({
      hasAlpha: true,
      height: 256,
      width: 256,
    })

    expect(result.bytes.byteLength).toBeLessThanOrEqual(256 * 1024)
  })

  it('flattens animated WebP to one static frame', async () => {
    const animation = await sharp(randomBytes(8 * 16 * 3), {
      raw: { channels: 3, height: 16, pageHeight: 8, width: 8 },
    }).webp({ delay: [100, 100] }).toBuffer()

    expect((await sharp(animation).metadata()).pages).toBe(2)
    const result = await decodeAvatarDataUrl(dataUrl(animation, 'webp'))
    const output = await sharp(result.bytes).metadata()

    expect(output.pages ?? 1).toBe(1)
    expect(output.height).toBe(8)
  })

  it('rejects unsupported types, noncanonical base64, mismatches and truncated files', async () => {
    const input = await photo(10, 10).png().toBuffer()

    for (const value of [
      'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      'data:image/png;base64,not-base64!',
      'data:image/svg+xml;base64,PHN2Zy8+',
      dataUrl(input, 'jpeg'),
      dataUrl(input.subarray(0, 8)),
      dataUrl(input.subarray(0, -25)),
      dataUrl(Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 '), 'webp'),
      `${dataUrl(input)}=`,
    ]) {
      await expect(decodeAvatarDataUrl(value)).rejects.toMatchObject(invalid)
    }
  })

  it('rejects a small compressed file above the decoded pixel limit', async () => {
    const image = await photo(4097, 4096).png().toBuffer()

    expect(image.byteLength).toBeLessThan(MAX_PROFILE_AVATAR_BYTES)
    await expect(decodeAvatarDataUrl(dataUrl(image))).rejects.toMatchObject(invalid)
  })

  it('rejects input over the decoded file size limit', async () => {
    const oversized = Buffer.alloc(MAX_PROFILE_AVATAR_BYTES + 1)

    oversized.write('89504e470d0a1a0a', 'hex')
    await expect(decodeAvatarDataUrl(dataUrl(oversized))).rejects.toMatchObject(invalid)
  })
})
