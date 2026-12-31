import type { PostCreateInput, PostRenderInput, PostUpdatePatch } from '../../interface'
import type { Database, Transaction } from '@/db'

import { hashtagKey } from '@chanyuxi/blog-contracts/posts'
import { and, eq, isNull, sql } from 'drizzle-orm'

import {
  entries,
  entryHashtags,
  entryRenders,
  hashtags,
} from '@/db/schema/app'

import { matchesVersion, selectHashtags } from './queries'

export function insertEntry(
  tx: Transaction,
  entry: Omit<PostCreateInput, 'hashtags' | 'render'>,
) {
  return tx.insert(entries).values(entry).returning()
}

export function publishEntry(
  db: Transaction,
  id: string,
  expectedVersion: number,
  publishedAt: Date,
  editedBy?: string,
) {
  return db
    .update(entries)
    .set({
      ...(editedBy === undefined ? {} : { lastEditedBy: editedBy }),
      publishedAt,
      status: 'published',
      version: sql`${entries.version} + 1`,
    })
    .where(matchesVersion(id, expectedVersion))
    .returning()
}

export function softDeleteEntry(db: Database, id: string) {
  return db
    .update(entries)
    .set({
      deletedAt: sql`now()`,
      version: sql`${entries.version} + 1`,
    })
    .where(and(eq(entries.id, id), isNull(entries.deletedAt)))
    .returning({ id: entries.id })
}

export async function syncHashtags(
  tx: Transaction,
  entryId: string,
  hashtagNames: string[],
) {
  await tx.delete(entryHashtags).where(eq(entryHashtags.entryId, entryId))

  if (hashtagNames.length === 0) {
    return []
  }

  const candidates = hashtagNames.map(name => ({ name, normalizedName: hashtagKey(name) }))

  // A fixed insertion order prevents concurrent saves with reversed inputs deadlocking.
  await tx.insert(hashtags)
    .values(candidates.toSorted((a, b) => a.normalizedName < b.normalizedName ? -1 : 1))
    .onConflictDoNothing({ target: hashtags.normalizedName })

  const existing = await selectHashtags(tx, candidates.map(item => item.normalizedName))
  const byKey = new Map(existing.map(item => [item.normalizedName, item]))
  const ordered = candidates.map(({ normalizedName }) => {
    const saved = byKey.get(normalizedName)

    if (!saved) {
      throw new Error('Saved hashtag was not found')
    }

    return saved
  })

  await tx.insert(entryHashtags).values(ordered.map(({ id }, position) => ({
    entryId, hashtagId: id, position,
  })))

  return ordered.map(item => item.name)
}

export function updateEntry(
  tx: Transaction,
  id: string,
  expectedVersion: number,
  entryPatch: Omit<PostUpdatePatch, 'hashtags' | 'render'>,
  editedBy?: string,
) {
  return tx
    .update(entries)
    .set({
      ...entryPatch,
      ...(editedBy === undefined ? {} : { lastEditedBy: editedBy }),
      version: sql`${entries.version} + 1`,
    })
    .where(matchesVersion(id, expectedVersion))
    .returning()
}

export async function upsertRender(
  tx: Transaction,
  entryId: string,
  render: PostRenderInput,
) {
  await tx
    .insert(entryRenders)
    .values({ entryId, ...render })
    .onConflictDoUpdate({
      set: {
        compilerVersion: render.compilerVersion,
        contentJson: render.contentJson,
        renderedAt: sql`now()`,
        sourceHash: render.sourceHash,
      },
      target: entryRenders.entryId,
    })
}
