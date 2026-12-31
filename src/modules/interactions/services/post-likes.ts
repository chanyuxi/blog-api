import type { PostLikesRepositoryPort } from '../post-likes/interface'
import type { LikeState } from '@chanyuxi/blog-contracts/interactions'

import { Inject, Injectable } from '@nestjs/common'

import { HttpError } from '@/core/http/error'

import { POST_NOT_FOUND_MESSAGE } from '../messages'
import { PostLikesRepository } from '../repository/post-likes'

@Injectable()
export class PostLikesService {
  constructor(
    @Inject(PostLikesRepository)
    private readonly postLikesRepository: PostLikesRepositoryPort,
  ) {}

  async like(userId: string, entryId: string): Promise<LikeState> {
    await this.requirePublishedPost(entryId)

    await this.postLikesRepository.addLike(entryId, userId)

    return {
      likeCount: await this.postLikesRepository.countLikes(entryId),
      liked: true,
    }
  }

  async state(userId: string, entryId: string): Promise<LikeState> {
    await this.requirePublishedPost(entryId)
    const [liked, likeCount] = await Promise.all([
      this.postLikesRepository.hasLike(entryId, userId),
      this.postLikesRepository.countLikes(entryId),
    ])

    return { likeCount, liked }
  }

  async unlike(userId: string, entryId: string): Promise<LikeState> {
    await this.requirePublishedPost(entryId)

    await this.postLikesRepository.removeLike(entryId, userId)

    return {
      likeCount: await this.postLikesRepository.countLikes(entryId),
      liked: false,
    }
  }

  private async requirePublishedPost(entryId: string) {
    if (!await this.postLikesRepository.isPublishedPost(entryId)) {
      throw HttpError.notFound(POST_NOT_FOUND_MESSAGE)
    }
  }
}
