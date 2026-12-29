import { postSlugSchema } from '@chanyuxi/blog-contracts/posts'
import { expect, it } from 'vitest'

import { suffixPostSlug, toPostSlug } from '@/shared/content/slug'

it('keeps generated slugs editable after adding a collision suffix', () => {
  const title = 'a'.repeat(77) + String.fromCodePoint(0x20000).repeat(10)
  const slug = toPostSlug(title)

  expect(postSlugSchema.parse(slug)).toBe(slug)

  const next = suffixPostSlug(slug, '2')

  expect(postSlugSchema.parse(next)).toBe(`${'a'.repeat(77)}-2`)
  expect(suffixPostSlug('a'.repeat(80), 'deadbeef')).toBe(
    `${'a'.repeat(71)}-deadbeef`,
  )
})
