import {
  authorPostListQuerySchema, createPostRequestSchema, hashtagListQuerySchema, hashtagSchema,
  postListQuerySchema, updatePostRequestSchema,
} from '@chanyuxi/blog-contracts/posts'
import { expect, it } from 'vitest'

import { normalizeHashtags } from '@/modules/posts/author/normalization'

it('uses NFC, strips one prefix and preserves the first spelling in input order', () => {
  const hashtags = [' #React ', 'react', '中文', '#C#', '#C++', '.NET', 'e\u0301', 'É']
  const request = createPostRequestSchema.parse({ hashtags, title: 'A' })

  expect(normalizeHashtags(request.hashtags)).toEqual(['React', '中文', 'C#', 'C++', '.NET', 'é'])
  expect(hashtagSchema.parse('#' + '🔥'.repeat(24))).toBe('🔥'.repeat(24))
  expect(postListQuerySchema.parse({ hashtag: ' #C# ' }).hashtag).toBe('C#')
  expect(hashtagListQuerySchema.parse({ search: ' # ' })).toEqual({ limit: 10, search: '' })
  expect(authorPostListQuerySchema.parse({ category: 'tech', hashtag: 'java' })).toEqual({ limit: 20 })
})

it('bounds raw input arrays, single-line names, slug format and suggestions', () => {
  for (const name of ['', ' ', '#', '##React', '# #java', '\nX', 'X\r', '\tX', 'a\u2028', '\u0085', '🔥'.repeat(25)]) {
    expect(hashtagSchema.safeParse(name).success).toBe(false)
  }

  expect(createPostRequestSchema.safeParse({ hashtags: Array.from({ length: 9 }, () => 'x'), title: 'A' }).success).toBe(false)
  expect(updatePostRequestSchema.safeParse({ hashtags: [], version: 1 }).success).toBe(true)
  expect(hashtagListQuerySchema.safeParse({ limit: 21 }).success).toBe(false)
  expect(hashtagListQuerySchema.safeParse({ limit: 0 }).success).toBe(false)
  expect(postListQuerySchema.safeParse({ category: 'A B' }).success).toBe(false)
})
