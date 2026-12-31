import type { PostLikesRepositoryPort } from '../post-likes/interface'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'

import { deletePostLike, insertPostLike } from './sql/post-likes/mutations'
import { selectPostLike, selectPostLikeCount } from './sql/post-likes/queries'
import { isPublishedPost } from './sql/queries'

@Injectable()
export class PostLikesRepository implements PostLikesRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  addLike(entryId: string, userId: string) {
    return insertPostLike(this.database, entryId, userId)
  }

  async countLikes(entryId: string) {
    const [row] = await selectPostLikeCount(this.database, entryId)

    return Number(row?.value ?? 0)
  }

  async hasLike(entryId: string, userId: string) {
    const [like] = await selectPostLike(this.database, entryId, userId)

    return like !== undefined
  }

  isPublishedPost(entryId: string) {
    return isPublishedPost(this.database, entryId)
  }

  removeLike(entryId: string, userId: string) {
    return deletePostLike(this.database, entryId, userId)
  }
}
