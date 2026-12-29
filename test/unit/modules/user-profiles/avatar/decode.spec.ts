import { Buffer } from 'node:buffer'

import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { MAX_PROFILE_AVATAR_BYTES } from '@chanyuxi/blog-contracts/profiles'
import { describe, expect, it } from 'vitest'

import { decodeAvatarDataUrl } from '@/modules/user-profiles/avatar/decode'

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function dataUrl(base64: string, type = 'image/png') {
  return `data:${type};base64,${base64}`
}

describe('decodeAvatarDataUrl', () => {
  it('decodes and hashes a supported image', () => {
    const result = decodeAvatarDataUrl(dataUrl(png.toString('base64')))

    expect(result.contentType).toBe('image/png')
    expect(result.extension).toBe('png')
    expect(result.bytes).toEqual(new Uint8Array(png))
    expect(result.contentHash).toMatch(/^[0-9a-f]{16}$/)
  })

  it('accepts WebP only when both RIFF and WEBP markers are present', () => {
    const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'latin1')
    const result = decodeAvatarDataUrl(
      dataUrl(webp.toString('base64'), 'image/webp'),
    )

    expect(result.extension).toBe('webp')

    const broken = Buffer.from(webp)

    broken.write('NOPE', 8, 'latin1')

    expect(() =>
      decodeAvatarDataUrl(dataUrl(broken.toString('base64'), 'image/webp')),
    ).toThrowError(expect.objectContaining({ code: ApiErrorCode.InvalidRequest }))
  })

  it('rejects unsupported or mismatched content', () => {
    for (const value of [
      'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      dataUrl('not-base64!'),
      dataUrl(Buffer.from('not an image').toString('base64')),
      dataUrl('<script>alert(1)</script>', 'image/svg+xml'),
    ]) {
      expect(() => decodeAvatarDataUrl(value)).toThrowError(
        expect.objectContaining({ code: ApiErrorCode.InvalidRequest }),
      )
    }
  })

  it('rejects oversized images', () => {
    const oversized = Buffer.alloc(MAX_PROFILE_AVATAR_BYTES + 1)

    png.copy(oversized)

    expect(() =>
      decodeAvatarDataUrl(dataUrl(oversized.toString('base64'))),
    ).toThrowError(
      expect.objectContaining({
        code: ApiErrorCode.InvalidRequest,
        fields: [{ code: ApiErrorCode.InvalidRequest, path: 'avatar' }],
        status: 400,
      }),
    )
  })
})
