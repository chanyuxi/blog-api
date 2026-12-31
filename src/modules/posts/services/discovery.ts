import type { DiscoveryRepositoryPort } from '../interface'
import type { HashtagListQuery, HashtagSuggestion } from '@chanyuxi/blog-contracts/posts'

import { Inject, Injectable } from '@nestjs/common'

import { PostsRepository } from '../repository/repository'

@Injectable()
export class DiscoveryService {
  constructor(@Inject(PostsRepository) private readonly postsRepository: DiscoveryRepositoryPort) {}

  categories() {
    return this.postsRepository.listCategories()
  }

  async hashtags({ limit, search }: HashtagListQuery): Promise<HashtagSuggestion[]> {
    return search ? this.postsRepository.suggestHashtags(search, limit) : []
  }
}
