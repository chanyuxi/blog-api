import type { PostCreateInput, PostRenderInput, PostUpdatePatch } from '../interface'
import type { Database, Transaction } from '@/db'

import { and, eq, inArray, isNull, sql } from 'drizzle-orm'

import {
  entries,
  entryRenders,
  entryTags,
  tags,
} from '@/db/schema/app'
import { dedupeTagNames } from '@/shared/content/tags'

import { matchesVersion } from './queries'

export function insertEntry(
  tx: Transaction,
  entry: Omit<PostCreateInput, 'render' | 'tags'>,
) {
  return tx.insert(entries).values(entry).returning()
}

export function publishEntry(
  db: Database,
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

export async function syncTags(
  tx: Transaction,
  entryId: string,
  tagNames: string[],
) {
  await tx.delete(entryTags).where(eq(entryTags.entryId, entryId))

  const orderedNames = dedupeTagNames(tagNames)

  if (orderedNames.length === 0) {
    return
  }

  const uniqueCandidates = orderedNames.map(name => ({
    name,
    normalizedName: name.toLowerCase(),
  }))

  await tx
    .insert(tags)
    .values(uniqueCandidates)
    .onConflictDoNothing({ target: tags.normalizedName })

  const existing = await tx
    .select({ id: tags.id, normalizedName: tags.normalizedName })
    .from(tags)
    .where(
      inArray(
        tags.normalizedName,
        uniqueCandidates.map(candidate => candidate.normalizedName),
      ),
    )
  const idByNormalized = new Map(
    existing.map(tag => [tag.normalizedName, tag.id]),
  )

  const links = orderedNames.flatMap((name, position) => {
    const tagId = idByNormalized.get(name.toLowerCase())

    return tagId === undefined ? [] : [{ entryId, position, tagId }]
  })

  if (links.length > 0) {
    await tx.insert(entryTags).values(links)
  }
}

export function updateEntry(
  tx: Transaction,
  id: string,
  expectedVersion: number,
  entryPatch: Omit<PostUpdatePatch, 'render' | 'tags'>,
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
