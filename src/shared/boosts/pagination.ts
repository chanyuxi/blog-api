import type { BoostTarget } from './interface'

import { boostIdSchema } from '@chanyuxi/blog-contracts/interactions'

import { createDateCursor } from '@/shared/pagination/cursor'

export function boostCursor({ commentId, id }: BoostTarget) {
  return createDateCursor(['createdAt'], {
    base64url: true,
    idSchema: boostIdSchema,
    invalidMessage: 'The Boost cursor is invalid',
    separator: commentId ? `|comment:${commentId}|` : `|post:${id}|`,
  })
}
