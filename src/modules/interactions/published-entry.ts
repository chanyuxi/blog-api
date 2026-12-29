import type { BlogDatabase } from '@/db/index'

import { and, eq, isNull } from 'drizzle-orm'

import { entries } from '@/db/schema/app'

export async function findPublishedEntryId(db: BlogDatabase, slug: string) {
  const [entry] = await db
    .select({ id: entries.id })
    .from(entries)
    .where(
      and(
        eq(entries.slug, slug),
        eq(entries.kind, 'post'),
        eq(entries.status, 'published'),
        isNull(entries.deletedAt),
      ),
    )
    .limit(1)

  return entry?.id
}
