import { describe, expect, it } from 'vitest'

import { trustProxySchema } from '@/core/config/trust-proxy'

describe('trust proxy configuration', () => {
  it('normalizes supported values into what Express accepts', () => {
    expect(trustProxySchema.parse(undefined)).toEqual(['loopback'])
    expect(trustProxySchema.parse('2')).toBe(2)
    expect(trustProxySchema.parse('true')).toBe(true)
    expect(trustProxySchema.parse('false')).toBe(false)
    expect(trustProxySchema.parse('loopback, 10.0.0.1')).toEqual([
      'loopback',
      '10.0.0.1',
    ])

    expect(trustProxySchema.parse('127.0.0.1')).toEqual(['127.0.0.1'])
    expect(trustProxySchema.parse('10.0.0.0/8')).toEqual(['10.0.0.0/8'])
  })

  it('rejects unknown proxies and mixed addresses and hop counts', () => {
    for (const value of [
      '',
      'everything',
      '10.0.0.0/33',
      'not-an-ip',
      'loopback, 2',
    ]) {
      expect(trustProxySchema.safeParse(value).success).toBe(false)
    }
  })
})
