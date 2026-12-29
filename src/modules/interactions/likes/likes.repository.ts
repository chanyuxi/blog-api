import type { BlogDatabase } from '@/db/index'

import { Inject, Injectable } from '@nestjs/common'
import { and, eq, sql } from 'drizzle-orm'

import { DATABASE } from '@/db/database.module'
import { entryLikes } from '@/db/schema/app'

import { findPublishedEntryId } from '../published-entry'

export interface LikesRepositoryPort {
  addLike: (entryId: string, userId: string) => Promise<void>
  countLikes: (entryId: string) => Promise<number>
  findPublishedEntryIdBySlug: (slug: string) => Promise<string | undefined>
  hasLike: (entryId: string, userId: string) => Promise<boolean>
  removeLike: (entryId: string, userId: string) => Promise<void>
}

@Injectable()
export class LikesRepository implements LikesRepositoryPort {
  constructor(@Inject(DATABASE) private readonly db: BlogDatabase) {}

  async addLike(entryId: string, userId: string) {
    await this.db
      .insert(entryLikes)
      .values({ entryId, userId })
      .onConflictDoNothing({ target: [entryLikes.userId, entryLikes.entryId] })
  }

  async countLikes(entryId: string) {
    const [row] = await this.db
      .select({ value: sql<number>`count(*)::int` })
      .from(entryLikes)
      .where(eq(entryLikes.entryId, entryId))

    return Number(row?.value ?? 0)
  }

  async findPublishedEntryIdBySlug(slug: string) {
    return findPublishedEntryId(this.db, slug)
  }

  async hasLike(entryId: string, userId: string) {
    const [like] = await this.db
      .select({ userId: entryLikes.userId })
      .from(entryLikes)
      .where(
        and(
          eq(entryLikes.entryId, entryId),
          eq(entryLikes.userId, userId),
        ),
      )
      .limit(1)

    return like !== undefined
  }

  async removeLike(entryId: string, userId: string) {
    await this.db
      .delete(entryLikes)
      .where(
        and(
          eq(entryLikes.entryId, entryId),
          eq(entryLikes.userId, userId),
        ),
      )
  }
}
