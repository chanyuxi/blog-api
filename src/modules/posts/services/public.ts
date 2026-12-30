import type { PublicPostsRepositoryPort } from '../interface'
import type { PostDetail, PostList } from '@chanyuxi/blog-contracts/posts'

import { Inject, Injectable } from '@nestjs/common'

import { paginate } from '@/shared/pagination/paginate'

import { postNotFound } from '../errors'
import { toPostDetail, toPostList } from '../mapper'
import { publishedCursor } from '../pagination'
import { readPostContent } from '../rendering/render'
import { PostsRepository } from '../repository/repository'

@Injectable()
export class PublicPostsService {
  constructor(
    @Inject(PostsRepository)
    private readonly postsRepository: PublicPostsRepositoryPort,
  ) {}

  async getPublic(id: string): Promise<PostDetail> {
    const post = await this.postsRepository.getDetailById(id)

    if (!post || post.status !== 'published') {
      throw postNotFound()
    }

    const content = await readPostContent(post, this.postsRepository)

    return toPostDetail(post, content)
  }

  async listPublished(
    limit: number,
    cursor?: string,
    search: string = '',
  ): Promise<PostList> {
    const result = await paginate({
      codec: publishedCursor,
      cursor,
      fetch: (take, after) => this.postsRepository.listPublished(take, after, search),
      limit,
    })

    return toPostList(result)
  }
}
