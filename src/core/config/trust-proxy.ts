import { isIP } from 'node:net'

import { z } from 'zod'

const PROXY_PRESETS = new Set(['linklocal', 'loopback', 'uniquelocal'])

function isTrustedProxyEntry(part: string) {
  if (PROXY_PRESETS.has(part)) {
    return true
  }

  if (part === '') {
    return false
  }

  const slash = part.indexOf('/')
  const address = slash === -1 ? part : part.slice(0, slash)
  const prefix = slash === -1 ? undefined : part.slice(slash + 1)
  const family = isIP(address)

  if (family === 0) {
    return false
  }

  if (prefix === undefined) {
    return true
  }

  if (!/^\d+$/.test(prefix)) {
    return false
  }

  const prefixLength = Number(prefix)

  return prefixLength >= 1 && prefixLength <= (family === 4 ? 32 : 128)
}

/** Accept a hop count, a boolean, or a list of trusted proxy addresses. */
function parseTrustProxy(value: string, ctx: z.RefinementCtx) {
  const trimmed = value.trim()

  if (trimmed === 'true') {
    return true
  }

  if (trimmed === 'false') {
    return false
  }

  if (/^\d+$/.test(trimmed)) {
    const hops = Number(trimmed)

    if (Number.isSafeInteger(hops)) {
      return hops
    }
  }
  else {
    const parts = trimmed.split(',').map(part => part.trim())

    if (parts.every(isTrustedProxyEntry)) {
      return parts
    }
  }

  ctx.addIssue({
    code: 'custom',
    message: 'Use Express trust proxy values such as loopback or proxy IPs',
  })

  return z.NEVER
}

export const trustProxySchema = z
  .string()
  .trim()
  .default('loopback')
  .transform(parseTrustProxy)
