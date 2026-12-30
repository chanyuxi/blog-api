import { randomUUID } from 'node:crypto'

import { postDetailSchema, postEditorSchema } from '@chanyuxi/blog-contracts/posts'
import { expect, it } from 'vitest'

import { toPostDetail, toPostEditor } from '@/modules/posts/mapper'

import { createdAt, makeDetail, updatedAt } from './fixtures'

it('maps public content without exposing editor or render cache fields', () => {
  const post = makeDetail({
    contentJson: ['stale'],
    contentMd: 'Source',
    id: randomUUID(),
    publishedAt: updatedAt,
    sourceHash: 'internal',
    status: 'published',
  })
  const detail = toPostDetail(post, ['fresh'])

  expect(postDetailSchema.strict().parse(detail)).toMatchObject({
    content: ['fresh'],
    createdAt: createdAt.toISOString(),
    publishedAt: updatedAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  })
})

it('preserves an unpublished draft and defaults its missing compiler version', () => {
  const post = makeDetail({ compilerVersion: null, contentMd: 'Draft', id: randomUUID() })
  const editor = toPostEditor(post)

  expect(postEditorSchema.strict().parse(editor)).toMatchObject({
    compilerVersion: 0,
    contentMd: 'Draft',
    publishedAt: null,
    version: post.version,
  })
})
