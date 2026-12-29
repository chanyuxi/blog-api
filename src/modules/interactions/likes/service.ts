import type { LikesRepositoryPort } from './interface'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http/error'

import { LikesRepository } from './repository'

const postNotFoundMessage = 'Post not found'

@Injectable()
export class LikesService {
  constructor(
    @Inject(LikesRepository)
    private readonly likesRepository: LikesRepositoryPort,
  ) {}

  async like(userId: string, entryId: string): Promise<LikeState> {
    await this.requirePublishedPost(entryId)

    await this.likesRepository.addLike(entryId, userId)

    return {
      likeCount: await this.likesRepository.countLikes(entryId),
      liked: true,
    }
  }

  async state(userId: string, entryId: string): Promise<LikeState> {
    await this.requirePublishedPost(entryId)
    const [liked, likeCount] = await Promise.all([
      this.likesRepository.hasLike(entryId, userId),
      this.likesRepository.countLikes(entryId),
    ])

    return { likeCount, liked }
  }

  async unlike(userId: string, entryId: string): Promise<LikeState> {
    await this.requirePublishedPost(entryId)

    await this.likesRepository.removeLike(entryId, userId)

    return {
      likeCount: await this.likesRepository.countLikes(entryId),
      liked: false,
    }
  }

  private async requirePublishedPost(entryId: string) {
    if (!await this.likesRepository.isPublishedPost(entryId)) {
      throw HttpError.notFound(postNotFoundMessage)
    }
  }
}
