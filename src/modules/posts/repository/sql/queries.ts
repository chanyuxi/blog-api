import type {
  PostAuthorListCursor,
  PostFilters,
  PostPublishedListCursor,
} from '../../interface'
import type { Database, DatabaseExecutor, Transaction } from '@/db'
import type { SQL } from 'drizzle-orm'

import { hashtagKey } from '@chanyuxi/blog-contracts/posts'
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  like,
  or,
  sql,
} from 'drizzle-orm'

import {
  categories,
  entries,
  entryRenders,
  hashtags,
  profiles,
} from '@/db/schema/app'
import { descendingPage } from '@/shared/pagination/condition'

import { authorCursor, publishedCursor } from '../../pagination'

const hashtagNamesSql = sql<string[]>`coalesce((
  select array_agg(t.name order by et.position)
  from app.entry_hashtags et
  inner join app.hashtags t on t.id = et.hashtag_id
  where et.entry_id = ${entries.id}
), '{}')`

const categoryColumns = {
  id: categories.id,
  // eslint-disable-next-line perfectionist/sort-objects -- Drizzle checks the first column for a missing LEFT JOIN row.
  description: categories.description,
  name: categories.name,
  slug: categories.slug,
}

const summaryColumns = {
  author: {
    avatarUrl: profiles.avatarUrl,
    displayName: profiles.displayName,
    id: entries.authorId,
  },
  boostCount: sql`case when ${entries.status} = 'published' then (
    select count(*) from app.entry_boosts b where b.entry_id = ${entries.id}
  ) else 0 end`.mapWith(Number),
  category: categoryColumns,

  // Interaction totals are derived independently from their tables so the
  // entry row and its editor version are never touched by likes or comments.
  commentCount: sql`(
    select count(*) from app.entry_comments ec
    where ec.entry_id = ${entries.id} and ec.deleted_at is null
  )`.mapWith(Number),
  createdAt: entries.createdAt,
  description: entries.description,
  hashtags: hashtagNamesSql,
  id: entries.id,
  likeCount: sql`(
    select count(*) from app.entry_likes el
    where el.entry_id = ${entries.id}
  )`.mapWith(Number),
  publishedAt: entries.publishedAt,
  status: entries.status,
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

export async function selectActiveCategory(tx: Transaction, id: string) {
  const [category] = await tx
    .select(categoryColumns)
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.isActive, true)))
    .for('share')

  return category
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
    .leftJoin(categories, eq(entries.categoryId, categories.id))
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

export function selectCategories(db: Database) {
  return db
    .select(categoryColumns)
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.position), asc(categories.slug))
}

export function selectDetail(db: DatabaseExecutor, id: string) {
  return db
    .select(detailColumns)
    .from(entries)
    .leftJoin(categories, eq(entries.categoryId, categories.id))
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .leftJoin(entryRenders, eq(entryRenders.entryId, entries.id))
    .where(
      and(
        eq(entries.id, id),
        eq(entries.status, 'published'),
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
    .leftJoin(categories, eq(entries.categoryId, categories.id))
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

export function selectHashtags(tx: Transaction, keys: string[]) {
  return tx
    .select({
      id: hashtags.id,
      name: hashtags.name,
      normalizedName: hashtags.normalizedName,
    })
    .from(hashtags)
    .where(inArray(hashtags.normalizedName, keys))
}

export function selectPublished(
  db: Database,
  limit: number,
  after: PostPublishedListCursor | undefined,
  { category, hashtag, search }: PostFilters,
) {
  const page = descendingPage(publishedCursor.keys, entries, after)

  return db
    .select(summaryColumns)
    .from(entries)
    .leftJoin(categories, eq(entries.categoryId, categories.id))
    .leftJoin(profiles, eq(entries.authorId, profiles.userId))
    .where(
      and(
        eq(entries.kind, 'post'),
        eq(entries.status, 'published'),
        isNull(entries.deletedAt),
        category ? eq(categories.slug, category) : undefined,
        hashtag ? hasHashtag(hashtag) : undefined,
        publishedSearchCondition(search),
        page.condition,
      ),
    )
    .orderBy(...page.orderBy)
    .limit(limit)
}

export function selectSuggestions(db: Database, search: string, limit: number) {
  const term = escapeLike(hashtagKey(search))

  return db
    .select({ name: hashtags.name })
    .from(hashtags)
    .where(
      and(
        like(hashtags.normalizedName, `%${term}%`),
        sql`exists (
        select 1 from app.entry_hashtags eh
        join app.entries e on e.id = eh.entry_id
        where eh.hashtag_id = ${hashtags.id}
          and e.kind = 'post' and e.status = 'published' and e.deleted_at is null
      )`,
      ),
    )
    .orderBy(
      desc(like(hashtags.normalizedName, `${term}%`)),
      asc(hashtags.normalizedName),
    )
    .limit(limit)
}

export function selectVersion(
  tx: Transaction,
  id: string,
  expectedVersion: number,
) {
  return tx
    .select({ categoryId: entries.categoryId, id: entries.id })
    .from(entries)
    .where(matchesVersion(id, expectedVersion))
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`)
}

function hasHashtag(name: string) {
  return sql`exists (
    select 1 from app.entry_hashtags eh
    where eh.entry_id = ${entries.id}
      and eh.hashtag_id = (
        select id from app.hashtags where normalized_name = ${hashtagKey(name)}
      )
  )`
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
        from app.entry_hashtags et
        inner join app.hashtags t on t.id = et.hashtag_id
        where et.entry_id = ${entries.id} and t.name ilike ${pattern}
      )`,
  )
}
