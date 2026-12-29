import { postIdSchema } from '@chanyuxi/blog-contracts/posts'

import { createDateCursor } from '@/shared/pagination/cursor'

const postCursorOptions = {
  idSchema: postIdSchema,
  invalidMessage: 'The pagination cursor is invalid',
  separator: '_',
}

export const authorCursor = createDateCursor(['updatedAt'], postCursorOptions)
export const publishedCursor = createDateCursor(
  ['publishedAt', 'createdAt'],
  postCursorOptions,
)
