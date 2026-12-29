import { describe, expect, it, vi } from 'vitest'

import { paginate } from '@/shared/pagination/paginate'

describe('paginate', () => {
  it('uses the last visible item as the cursor and keeps the extra row for the next page', async () => {
    const codec = { decode: Number, encode: String }
    const rows = [4, 3, 2, 1]
    const fetch = vi.fn(async (take: number, after?: number) =>
      rows.filter(id => after === undefined || id < after).slice(0, take),
    )

    const first = await paginate({ codec, fetch, limit: 2 })

    expect(fetch).toHaveBeenCalledWith(3, undefined)
    expect(first).toEqual({ items: [4, 3], nextCursor: '3' })

    const last = await paginate({ codec, cursor: '3', fetch, limit: 2 })

    expect(fetch).toHaveBeenLastCalledWith(3, 3)
    expect(last).toEqual({ items: [2, 1], nextCursor: null })
  })

  it.each([[], [1], [2, 1]].map(rows => ({ rows })))(
    'does not encode a cursor when there is no extra row ($rows)',
    async ({ rows }) => {
      const codec = { decode: vi.fn(), encode: vi.fn() }
      const page = await paginate({ codec, fetch: async () => rows, limit: 2 })

      expect(page).toEqual({ items: rows, nextCursor: null })
      expect(codec.decode).not.toHaveBeenCalled()
      expect(codec.encode).not.toHaveBeenCalled()
    },
  )
})
