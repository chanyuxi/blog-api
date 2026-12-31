import type {
  AuthorPostsRepositoryPort,
  DiscoveryRepositoryPort,
  PostAuthorListCursor,
  PostCreateInput,
  PostFilters,
  PostPublishedListCursor,
  PostRenderInput,
  PostUpdatePatch,
  PublicPostsRepositoryPort,
} from '../interface'
import type { Database } from '@/db'

import { POST_BOOST_PREVIEW_SIZE } from '@chanyuxi/blog-contracts/interactions'
import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'
import { selectBoosts } from '@/modules/interactions/repository/sql/boosts/queries'

import {
  insertEntry,
  publishEntry,
  softDeleteEntry,
  syncHashtags,
  updateEntry,
  upsertRender,
} from './sql/mutations'
import {
  selectActiveCategory,
  selectByAuthor,
  selectCategories,
  selectDetail,
  selectEditor,
  selectPublished,
  selectSuggestions,
  selectVersion,
} from './sql/queries'

@Injectable()
export class PostsRepository
implements AuthorPostsRepositoryPort, DiscoveryRepositoryPort, PublicPostsRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  async create(input: PostCreateInput) {
    return this.database.transaction(async (tx) => {
      const { hashtags: hashtagNames, render, ...entryInput } = input

      if (input.categoryId && !await selectActiveCategory(tx, input.categoryId)) {
        return 'invalidCategory' as const
      }

      const [entry] = await insertEntry(tx, entryInput)

      if (!entry) {
        throw new Error('Entry insert returned no row')
      }

      await upsertRender(tx, entry.id, render)
      await syncHashtags(tx, entry.id, hashtagNames)

      return entry
    })
  }

  async delete(id: string) {
    await softDeleteEntry(this.database, id)
  }

  async getById(id: string) {
    const [post] = await selectEditor(this.database, id)

    return post
  }

  async getDetailById(id: string) {
    return this.database.transaction(async (tx) => {
      const [post] = await selectDetail(tx, id)

      if (!post) {
        return undefined
      }

      const boosts = post.boostCount
        ? await selectBoosts(tx, { id }, POST_BOOST_PREVIEW_SIZE + 1)
        : []

      return { ...post, boosts }
    }, { accessMode: 'read only', isolationLevel: 'repeatable read' })
  }

  async listByAuthor(
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) {
    return selectByAuthor(this.database, authorId, limit, after)
  }

  listCategories() {
    return selectCategories(this.database)
  }

  async listPublished(
    limit: number,
    after: PostPublishedListCursor | undefined,
    filters: PostFilters,
  ) {
    return selectPublished(this.database, limit, after, filters)
  }

  async publish(
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) {
    return this.database.transaction(async (tx) => {
      const [draft] = await selectVersion(tx, id, expectedVersion).for('no key update')

      if (!draft) {
        return undefined
      }

      if (!draft.categoryId || !await selectActiveCategory(tx, draft.categoryId)) {
        return 'invalidCategory' as const
      }

      const [post] = await publishEntry(tx, id, expectedVersion, publishedAt, editedBy)

      return post
    })
  }

  suggestHashtags(search: string, limit: number) {
    return selectSuggestions(this.database, search, limit)
  }

  async update(
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) {
    return this.database.transaction(async (tx) => {
      const { hashtags: hashtagNames, render, ...entryPatch } = patch
      const category = typeof patch.categoryId === 'string'
        ? await selectActiveCategory(tx, patch.categoryId)
        : patch.categoryId

      if (patch.categoryId && !category) {
        return 'invalidCategory' as const
      }

      const [post] = await updateEntry(
        tx,
        id,
        expectedVersion,
        entryPatch,
        editedBy,
      )

      if (!post) {
        return undefined
      }

      if (render) {
        await upsertRender(tx, id, render)
      }

      const hashtags = hashtagNames === undefined
        ? undefined
        : await syncHashtags(tx, id, hashtagNames)

      return { ...post, category, hashtags }
    })
  }

  async updateCompiled(
    id: string,
    render: PostRenderInput,
    expectedVersion: number,
  ) {
    await this.database.transaction(async (tx) => {
      const [entry] = await selectVersion(tx, id, expectedVersion).for('share')

      if (!entry) {
        return
      }

      await upsertRender(tx, id, render)
    })
  }
}
