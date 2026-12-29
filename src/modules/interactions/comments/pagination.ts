import { commentIdSchema } from '@chanyuxi/blog-contracts/interactions'

import { createDateCursor } from '@/shared/pagination/cursor'

export const commentCursor = createDateCursor(['createdAt'], {
  base64url: true,
  idSchema: commentIdSchema,
  invalidMessage: 'The comment cursor is invalid',
  separator: '|',
})
