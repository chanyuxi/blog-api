import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'
import { postListQuerySchema } from '@chanyuxi/blog-contracts/posts'
import { expect, it } from 'vitest'

import { validate } from '@/core/http/validation.pipe'

it('coerces pagination and reports invalid fields without the input value', () => {
  const pipe = validate(postListQuerySchema)

  expect(pipe.transform({ limit: '8' }, { type: 'query' })).toMatchObject({
    limit: 8,
    search: '',
  })
  expect(
    pipe.transform({ cursor: 'next-page', limit: '8' }, { type: 'query' }),
  ).toMatchObject({ cursor: 'next-page', limit: 8 })
  expect(() =>
    pipe.transform({ limit: '0' }, { type: 'query' }),
  ).toThrowError(
    expect.objectContaining({
      code: ApiErrorCode.InvalidRequest,
      fields: [{ code: 'too_small', path: 'limit' }],
      status: 400,
    }),
  )
})
