import type { Database } from '@/db'

import { and, eq, isNull } from 'drizzle-orm'

import { entries } from '@/db/schema/app'

export async function isPublishedPost(db: Database, entryId: string) {
  const [entry] = await db
    .select({ id: entries.id })
    .from(entries)
    .where(
      and(
        eq(entries.id, entryId),
        eq(entries.kind, 'post'),
        eq(entries.status, 'published'),
        isNull(entries.deletedAt),
      ),
    )
    .limit(1)

  return entry !== undefined
}
