import type { PublicPostsRepositoryPort } from '../types'
import type { PostDetail, PostList } from '@chanyuxi/blog-contracts/posts'

import { Inject, Injectable } from '@nestjs/common'

import { toPostList, toSummary } from '../mapper'
import { parsePublishedCursor } from '../pagination'
import { readPostContent } from '../render'
import { PostsRepository } from '../repository/posts.repository'

import { postNotFound } from './errors'

@Injectable()
export class PublicPostsService {
  constructor(
    @Inject(PostsRepository)
    private readonly repository: PublicPostsRepositoryPort,
  ) {}

  async getPublic(slug: string): Promise<PostDetail> {
    const post = await this.repository.getBySlug(slug)

    if (!post || post.status !== 'published') {
      throw postNotFound()
    }

    const content = await readPostContent(post, this.repository)

    return { ...toSummary(post), content }
  }

  async listPublished(
    limit: number,
    cursor?: string,
    search: string = '',
  ): Promise<PostList> {
    const after
      = cursor === undefined ? undefined : parsePublishedCursor(cursor)
    const result = await this.repository.listPublished(limit, after, search)

    return toPostList(result)
  }
}
