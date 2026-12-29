import type { PostAuthorListCursor, PostPublishedListCursor } from '../types'
import type { BlogDatabase } from '@/db/index'
import type { SQL } from 'drizzle-orm'

import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm'

import { entries, entryRenders, profiles } from '@/db/schema/app'

import { detailColumns, editorColumns, summaryColumns } from './projection'

export function matchesVersion(id: string, expectedVersion: number) {
  return and(
    eq(entries.id, id),
    eq(entries.kind, 'post'),
    eq(entries.version, expectedVersion),
    isNull(entries.deletedAt),
  )
}

export function selectByAuthor(
  db: BlogDatabase,
  authorId: string,
  limit: number,
  after?: PostAuthorListCursor,
) {
  return db
    .select(summaryColumns)
    .from(entries)
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .where(
      and(
        eq(entries.kind, 'post'),
        eq(entries.authorId, authorId),
        isNull(entries.deletedAt),
        authorCursorCondition(after),
      ),
    )
    .orderBy(desc(entries.updatedAt), desc(entries.id))
    .limit(limit + 1)
}

export function selectDetail(db: BlogDatabase, slug: string) {
  return db
    .select(detailColumns)
    .from(entries)
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .leftJoin(entryRenders, eq(entryRenders.entryId, entries.id))
    .where(
      and(
        eq(entries.slug, slug),
        eq(entries.kind, 'post'),
        isNull(entries.deletedAt),
      ),
    )
    .limit(1)
}

export function selectEditor(db: BlogDatabase, id: string) {
  return db
    .select(editorColumns)
    .from(entries)
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .leftJoin(entryRenders, eq(entryRenders.entryId, entries.id))
    .where(
      and(
        eq(entries.id, id),
        eq(entries.kind, 'post'),
        isNull(entries.deletedAt),
      ),
    )
    .limit(1)
}

export function selectExistingSlugs(
  db: BlogDatabase,
  slugs: string[],
  excludeId?: string,
) {
  return db
    .select({ slug: entries.slug })
    .from(entries)
    .where(
      and(
        isNull(entries.deletedAt),
        excludeId === undefined
          ? inArray(entries.slug, slugs)
          : and(inArray(entries.slug, slugs), ne(entries.id, excludeId)),
      ),
    )
}

export function selectPublished(
  db: BlogDatabase,
  limit: number,
  after: PostPublishedListCursor | undefined,
  search: string,
) {
  return db
    .select(summaryColumns)
    .from(entries)
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .where(
      and(
        eq(entries.kind, 'post'),
        eq(entries.status, 'published'),
        isNull(entries.deletedAt),
        publishedSearchCondition(search),
        publishedCursorCondition(after),
      ),
    )
    .orderBy(
      desc(entries.publishedAt),
      desc(entries.createdAt),
      desc(entries.id),
    )
    .limit(limit + 1)
}

function authorCursorCondition(
  after?: PostAuthorListCursor,
): SQL | undefined {
  return after
    ? or(
        lt(entries.updatedAt, after.updatedAt),
        and(
          eq(entries.updatedAt, after.updatedAt),
          lt(entries.id, after.id),
        ),
      )
    : undefined
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`)
}

function publishedCursorCondition(
  after: PostPublishedListCursor | undefined,
): SQL | undefined {
  return after
    ? or(
        lt(entries.publishedAt, after.publishedAt),
        and(
          eq(entries.publishedAt, after.publishedAt),
          or(
            lt(entries.createdAt, after.createdAt),
            and(
              eq(entries.createdAt, after.createdAt),
              lt(entries.id, after.id),
            ),
          ),
        ),
      )
    : undefined
}

function publishedSearchCondition(search: string): SQL | undefined {
  if (!search) {
    return undefined
  }

  const pattern = `%${escapeLike(search)}%`

  return or(
    ilike(entries.title, pattern),
    ilike(entries.description, pattern),
    ilike(profiles.displayName, pattern),
    sql`exists (
        select 1
        from app.entry_tags et
        inner join app.tags t on t.id = et.tag_id
        where et.entry_id = ${entries.id} and t.name ilike ${pattern}
      )`,
  )
}
