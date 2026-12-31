import type { boostCursor } from './pagination'
import type { PostAuthor } from '@chanyuxi/blog-contracts/posts'

export type BoostCursor = ReturnType<ReturnType<typeof boostCursor>['decode']>

export interface BoostRecord {
  author: PostAuthor
  body: string
  createdAt: Date
  id: string
  updatedAt: Date
}

export interface BoostTarget {
  commentId?: string
  id: string
}
