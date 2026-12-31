import type { Buffer } from 'node:buffer'

import sharp from 'sharp'

interface WebpOptions {
  fit: 'cover' | 'inside'
  maxBytes: number
  maxEdge: number
  maxInputPixels: number
  quality: number
}

/** Decode one frame, apply EXIF orientation and strip metadata on export. */
export async function encodeWebp(
  input: Buffer,
  contentType: 'image/jpeg' | 'image/png' | 'image/webp',
  options: WebpOptions,
): Promise<Buffer> {
  const image = sharp(input, {
    failOn: 'warning',
    limitInputPixels: options.maxInputPixels,
    pages: 1,
  })
  const { format, height, width } = await image.metadata()

  if (`image/${format}` !== contentType) {
    throw new Error('Unexpected image format')
  }

  const edge = options.fit === 'cover'
    ? Math.min(options.maxEdge, width, height)
    : options.maxEdge
  const encode = (size: number) => image.clone()
    .autoOrient()
    .resize(size, size, { fit: options.fit, withoutEnlargement: true })
    .webp({ quality: options.quality })
    .toBuffer()

  let output = await encode(edge)

  // Noisy transparency can dominate the file size even at low RGB quality.
  if (output.byteLength > options.maxBytes && edge > 1) {
    output = await encode(Math.floor(edge / 2))
  }

  if (output.byteLength > options.maxBytes) {
    throw new Error('Encoded image exceeds the byte limit')
  }

  return output
}
