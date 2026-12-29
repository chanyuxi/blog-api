import type { LikesRepositoryPort } from './interface'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'

import { isPublishedPost } from '../sql/queries'

import { deleteLike, insertLike } from './sql/mutations'
import { selectLike, selectLikeCount } from './sql/queries'

@Injectable()
export class LikesRepository implements LikesRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  addLike(entryId: string, userId: string) {
    return insertLike(this.database, entryId, userId)
  }

  async countLikes(entryId: string) {
    const [row] = await selectLikeCount(this.database, entryId)

    return Number(row?.value ?? 0)
  }

  async hasLike(entryId: string, userId: string) {
    const [like] = await selectLike(this.database, entryId, userId)

    return like !== undefined
  }

  isPublishedPost(entryId: string) {
    return isPublishedPost(this.database, entryId)
  }

  removeLike(entryId: string, userId: string) {
    return deleteLike(this.database, entryId, userId)
  }
}
