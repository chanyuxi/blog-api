import type { PostRenderInput } from './posts.types'
import type { BlogDatabase } from '@/db/index'

import { eq, inArray, sql } from 'drizzle-orm'

import {
  authorQuotas,
  entryRenders,
  entryTags,
  tags,
} from '@/db/schema/app'
import { dedupeTagNames } from '@/shared/utils/tags'

export type Transaction = Parameters<
  Parameters<BlogDatabase['transaction']>[0]
>[0]

export async function decrementAuthorQuota(
  tx: Transaction,
  userId: string,
): Promise<void> {
  await tx
    .update(authorQuotas)
    .set({
      entryCount: sql`greatest(${authorQuotas.entryCount} - 1, 0)`,
    })
    .where(eq(authorQuotas.userId, userId))
}

export async function incrementAuthorQuota(
  tx: Transaction,
  userId: string,
): Promise<void> {
  await tx
    .update(authorQuotas)
    .set({ entryCount: sql`${authorQuotas.entryCount} + 1` })
    .where(eq(authorQuotas.userId, userId))
}

// Only the author's quota row is locked; content writes never lock the
// profile row and never count the whole entries table.
export async function lockAuthorQuota(
  tx: Transaction,
  userId: string,
): Promise<number> {
  await tx
    .insert(authorQuotas)
    .values({ userId })
    .onConflictDoNothing({ target: authorQuotas.userId })

  const [quota] = await tx
    .select({ entryCount: authorQuotas.entryCount })
    .from(authorQuotas)
    .where(eq(authorQuotas.userId, userId))
    .for('update')

  if (!quota) {
    throw new Error('Author quota row returned no row')
  }

  return quota.entryCount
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
