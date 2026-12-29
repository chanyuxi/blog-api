import { commentListQuerySchema, commentListSchema } from '@chanyuxi/blog-contracts/interactions'
import { cursorPageQuerySchema } from '@chanyuxi/blog-contracts/pagination'
import { postListQuerySchema, postListSchema } from '@chanyuxi/blog-contracts/posts'
import { describe, expect, it } from 'vitest'

describe('pagination contracts', () => {
  it('preserves the public defaults and post search normalization', () => {
    expect(postListQuerySchema.parse({})).toEqual({ limit: 20, search: '' })
    expect(postListQuerySchema.parse({ search: '  blog  ' }).search).toBe('blog')
    expect(commentListQuerySchema.parse({})).toEqual({ limit: 20 })
    expect(cursorPageQuerySchema(5, 10).parse({})).toEqual({ limit: 5 })
    expect(cursorPageQuerySchema(5, 10).safeParse({ limit: 11 }).success).toBe(false)
  })

  it('preserves the validation stage for empty cursors', () => {
    expect(postListQuerySchema.safeParse({ cursor: '' }).success).toBe(false)
    expect(commentListQuerySchema.parse({ cursor: '' }).cursor).toBe('')
  })

  it.each([
    { list: postListSchema, name: 'posts', query: postListQuerySchema },
    { list: commentListSchema, name: 'comments', query: commentListQuerySchema },
  ])('keeps the request bounds and page shape for $name', ({ list, query }) => {
    expect(query.parse({ limit: '50' }).limit).toBe(50)
    expect(query.safeParse({ limit: 0 }).success).toBe(false)
    expect(query.safeParse({ limit: 51 }).success).toBe(false)
    expect(query.safeParse({ cursor: 'a'.repeat(201) }).success).toBe(false)
    expect(list.parse({ items: [], nextCursor: null })).toEqual({ items: [], nextCursor: null })
    expect(list.safeParse({ items: [] }).success).toBe(false)
  })
})
