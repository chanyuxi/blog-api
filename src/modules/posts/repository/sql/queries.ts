import type { PostAuthorListCursor, PostPublishedListCursor } from '../../interface'
import type { Database, Transaction } from '@/db'
import type { SQL } from 'drizzle-orm'

import { and, eq, ilike, isNull, or, sql } from 'drizzle-orm'

import { entries, entryRenders, profiles } from '@/db/schema/app'
import { descendingPage } from '@/shared/pagination/condition'

import { authorCursor, publishedCursor } from '../../pagination'

const tagNamesSql = sql<string[]>`coalesce((
  select array_agg(t.name order by et.position)
  from app.entry_tags et
  inner join app.tags t on t.id = et.tag_id
  where et.entry_id = ${entries.id}
), '{}')`

const summaryColumns = {
  author: {
    avatarUrl: profiles.avatarUrl,
    displayName: profiles.displayName,
    id: entries.authorId,
  },

  // Interaction totals are derived independently from their tables so the
  // entry row and its editor version are never touched by likes or comments.
  commentCount: sql`(
    select count(*) from app.entry_comments ec
    where ec.entry_id = ${entries.id} and ec.deleted_at is null
  )`.mapWith(Number),
  createdAt: entries.createdAt,
  description: entries.description,
  id: entries.id,
  likeCount: sql`(
    select count(*) from app.entry_likes el
    where el.entry_id = ${entries.id}
  )`.mapWith(Number),
  publishedAt: entries.publishedAt,
  status: entries.status,
  tags: tagNamesSql,
  title: entries.title,
  updatedAt: entries.updatedAt,
}

const editorColumns = {
  ...summaryColumns,
  compilerVersion: entryRenders.compilerVersion,
  contentMd: entries.contentMd,
  version: entries.version,
}

const detailColumns = {
  ...editorColumns,
  contentJson: entryRenders.contentJson,
  sourceHash: entryRenders.sourceHash,
}

export function matchesVersion(id: string, expectedVersion: number) {
  return and(
    eq(entries.id, id),
    eq(entries.kind, 'post'),
    eq(entries.version, expectedVersion),
    isNull(entries.deletedAt),
  )
}

export function selectByAuthor(
  db: Database,
  authorId: string,
  limit: number,
  after?: PostAuthorListCursor,
) {
  const page = descendingPage(authorCursor.keys, entries, after)

  return db
    .select(summaryColumns)
    .from(entries)
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .where(
      and(
        eq(entries.kind, 'post'),
        eq(entries.authorId, authorId),
        isNull(entries.deletedAt),
        page.condition,
      ),
    )
    .orderBy(...page.orderBy)
    .limit(limit)
}

export function selectDetail(db: Database, id: string) {
  return db
    .select(detailColumns)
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

export function selectEditor(db: Database, id: string) {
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

export function selectPublished(
  db: Database,
  limit: number,
  after: PostPublishedListCursor | undefined,
  search: string,
) {
  const page = descendingPage(publishedCursor.keys, entries, after)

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
        page.condition,
      ),
    )
    .orderBy(...page.orderBy)
    .limit(limit)
}

// Keep the version stable until the transaction replaces the render cache.
export function selectVersionForShare(
  tx: Transaction,
  id: string,
  expectedVersion: number,
) {
  return tx
    .select({ id: entries.id })
    .from(entries)
    .where(matchesVersion(id, expectedVersion))
    .for('share')
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`)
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
