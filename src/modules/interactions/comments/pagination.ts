import { commentIdSchema } from '@chanyuxi/blog-contracts/interactions'

import { createDateCursor } from '@/shared/pagination/cursor'

export const commentCursor = createDateCursor(['createdAt'], {
  base64url: true,
  idSchema: commentIdSchema,
  invalidMessage: 'The comment cursor is invalid',
  separator: '|',
})

// A continuation from one thread cannot skip replies in a different thread.
export function replyCursor(rootId: string) {
  return createDateCursor(['createdAt'], {
    base64url: true,
    idSchema: commentIdSchema,
    invalidMessage: 'The reply cursor is invalid',
    separator: `|${rootId}|`,
  })
}
