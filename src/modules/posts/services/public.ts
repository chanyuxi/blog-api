import type { PublicPostsRepositoryPort } from '../interface'
import type { PostDetail, PostList, PostListQuery } from '@chanyuxi/blog-contracts/posts'

import { Inject, Injectable } from '@nestjs/common'

import { paginate } from '@/shared/pagination/paginate'

import { postNotFound } from '../errors'
import { toPostDetail, toPostList } from '../mapper'
import { publishedCursor } from '../pagination'
import { getOrCompilePostContent } from '../rendering/render'
import { PostsRepository } from '../repository/repository'

@Injectable()
export class PublicPostsService {
  constructor(
    @Inject(PostsRepository)
    private readonly postsRepository: PublicPostsRepositoryPort,
  ) {}

  async getPublicDetail(id: string): Promise<PostDetail> {
    const post = await this.postsRepository.getDetailById(id)

    if (!post || post.status !== 'published') {
      throw postNotFound()
    }

    const content = await getOrCompilePostContent(post, this.postsRepository)

    return toPostDetail(post, content)
  }

  async listPublished({ cursor, limit, ...filters }: PostListQuery): Promise<PostList> {
    const result = await paginate({
      codec: publishedCursor,
      cursor,
      fetch: (take, after) => this.postsRepository.listPublished(take, after, filters),
      limit,
    })

    return toPostList(result)
  }
}
