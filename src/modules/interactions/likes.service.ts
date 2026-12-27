import type {
  InteractionsRepositoryPort,
} from './interactions.repository'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

import { LikeErrorCode } from '@chanyuxi/blog-contracts/interactions'
import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http'

import { InteractionsRepository } from './interactions.repository'

const postNotFoundMessage = 'Post not found'

@Injectable()
export class LikesService {
  constructor(
    @Inject(InteractionsRepository)
    private readonly repository: InteractionsRepositoryPort,
  ) {}

  async like(userId: string, slug: string): Promise<LikeState> {
    const entryId = await this.requireEntry(slug)

    await this.repository.addLike(entryId, userId)

    return {
      likeCount: await this.repository.countLikes(entryId),
      liked: true,
    }
  }

  async state(userId: string, slug: string): Promise<LikeState> {
    const entryId = await this.requireEntry(slug)
    const [liked, likeCount] = await Promise.all([
      this.repository.hasLike(entryId, userId),
      this.repository.countLikes(entryId),
    ])

    return { likeCount, liked }
  }

  async unlike(userId: string, slug: string): Promise<LikeState> {
    const entryId = await this.requireEntry(slug)

    await this.repository.removeLike(entryId, userId)

    return {
      likeCount: await this.repository.countLikes(entryId),
      liked: false,
    }
  }

  private async requireEntry(slug: string) {
    const entryId = await this.repository.findPublishedEntryIdBySlug(slug)

    if (entryId === undefined) {
      throw new HttpError(404, LikeErrorCode.NotFound, postNotFoundMessage)
    }

    return entryId
  }
}
