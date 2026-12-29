import type {
  AuthorPostsRepositoryPort,
  PostAuthorListCursor,
  PostCreateInput,
  PostPublishedListCursor,
  PostRenderInput,
  PostUpdatePatch,
  PublicPostsRepositoryPort,
} from './interface'
import type { Database } from '@/db'

import { Inject, Injectable } from '@nestjs/common'

import { DATABASE_TOKEN } from '@/db/module'

import {
  insertEntry,
  publishEntry,
  softDeleteEntry,
  syncTags,
  updateEntry,
  upsertRender,
} from './sql/mutations'
import { mapDetail, mapEditor, mapSummary } from './sql/projection'
import {
  selectByAuthor,
  selectDetail,
  selectEditor,
  selectPublished,
  selectVersionForShare,
} from './sql/queries'

@Injectable()
export class PostsRepository
implements AuthorPostsRepositoryPort, PublicPostsRepositoryPort {
  constructor(@Inject(DATABASE_TOKEN) private readonly database: Database) {}

  async create(input: PostCreateInput) {
    return this.database.transaction(async (tx) => {
      const { render, tags: tagNames, ...entryInput } = input

      const [entry] = await insertEntry(tx, entryInput)

      if (!entry) {
        throw new Error('Entry insert returned no row')
      }

      await upsertRender(tx, entry.id, render)
      await syncTags(tx, entry.id, tagNames)

      return entry
    })
  }

  async delete(id: string) {
    await softDeleteEntry(this.database, id)
  }

  async getById(id: string) {
    const [post] = await selectEditor(this.database, id)

    return post ? mapEditor(post) : undefined
  }

  async getDetailById(id: string) {
    const [post] = await selectDetail(this.database, id)

    return post ? mapDetail(post) : undefined
  }

  async listByAuthor(
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) {
    const rows = await selectByAuthor(this.database, authorId, limit, after)

    return rows.map(mapSummary)
  }

  async listPublished(
    limit: number,
    after: PostPublishedListCursor | undefined,
    search: string,
  ) {
    const rows = await selectPublished(this.database, limit, after, search)

    return rows.map(mapSummary)
  }

  async publish(
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) {
    const [post] = await publishEntry(
      this.database,
      id,
      expectedVersion,
      publishedAt,
      editedBy,
    )

    return post
  }

  async update(
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) {
    return this.database.transaction(async (tx) => {
      const { render, tags: tagNames, ...entryPatch } = patch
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

      if (tagNames !== undefined) {
        await syncTags(tx, id, tagNames)
      }

      return post
    })
  }

  async updateCompiled(
    id: string,
    render: PostRenderInput,
    expectedVersion: number,
  ) {
    await this.database.transaction(async (tx) => {
      const [entry] = await selectVersionForShare(tx, id, expectedVersion)

      if (!entry) {
        return
      }

      await upsertRender(tx, id, render)
    })
  }
}
