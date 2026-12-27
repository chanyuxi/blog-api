import type { BlogDatabase } from '@/db/index'
import type { Entry } from '@/db/schema'
import type { CompiledMarkdownNode } from '@chanyuxi/blog-contracts/markdown'
import type { PostStatus } from '@chanyuxi/blog-contracts/posts'
import type { SQL } from 'drizzle-orm'

import { Inject, Injectable } from '@nestjs/common'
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

import { DATABASE } from '@/db/database.module'
import {
  authorQuotas,
  entries,
  entryRenders,
  entryTags,
  profiles,
  tags,
} from '@/db/schema'
import { dedupeTagNames } from '@/shared/utils/tags'

export interface PostAuthorListCursor {
  id: string
  updatedAt: Date
}

export interface PostAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface PostCreateInput {
  authorId: string
  contentMd: string
  description: null | string
  kind: Entry['kind']
  render: PostRenderInput
  slug: string
  tags: string[]
  title: string
}

export interface PostDetailRecord extends PostEditorRecord {
  contentJson: CompiledMarkdownNode[] | null
  sourceHash: null | string
}

export interface PostEditorRecord extends PostSummaryRecord {
  compilerVersion: null | number
  contentMd: string
  version: number
}

export interface PostListPage {
  items: PostSummaryRecord[]
  nextCursor: null | string
}

export interface PostPublishedListCursor {
  createdAt: Date
  id: string
  publishedAt: Date
}

export interface PostRenderInput {
  compilerVersion: number
  contentJson: CompiledMarkdownNode[]
  sourceHash: string
}

export interface PostSummaryRecord {
  author: PostAuthorRecord
  commentCount: number
  createdAt: Date
  description: null | string
  id: string
  likeCount: number
  publishedAt: Date | null
  slug: string
  status: PostStatus
  tags: string[]
  title: string
  updatedAt: Date
}

export interface PostUpdatePatch {
  contentMd?: string
  description?: null | string
  render?: PostRenderInput
  slug?: string
  tags?: string[]
  title?: string
}

type Transaction = Parameters<Parameters<BlogDatabase['transaction']>[0]>[0]

const tagNamesSql = sql<string[]>`coalesce((
  select array_agg(t.name order by et.position)
  from app.entry_tags et
  inner join app.tags t on t.id = et.tag_id
  where et.entry_id = ${entries.id}
), '{}')`

const summaryColumns = {
  authorAvatarUrl: profiles.avatarUrl,
  authorDisplayName: profiles.displayName,
  authorId: entries.authorId,

  // Interaction totals are derived independently from their tables so the
  // entry row and its editor version are never touched by likes or comments.
  commentCount: sql<number>`(
    select count(*)::int from app.entry_comments ec
    where ec.entry_id = ${entries.id} and ec.deleted_at is null
  )`,
  createdAt: entries.createdAt,
  description: entries.description,
  id: entries.id,
  likeCount: sql<number>`(
    select count(*)::int from app.entry_likes el
    where el.entry_id = ${entries.id}
  )`,
  publishedAt: entries.publishedAt,
  slug: entries.slug,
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

export interface PostsRepositoryPort {
  create: (input: PostCreateInput, limit: number) => Promise<Entry | undefined>
  delete: (id: string) => Promise<void>

  findExistingSlugs: (slugs: string[], excludeId?: string) => Promise<string[]>
  getById: (id: string) => Promise<PostEditorRecord | undefined>
  getBySlug: (slug: string) => Promise<PostDetailRecord | undefined>

  listByAuthor: (
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) => Promise<PostListPage>

  listPublished: (
    limit: number,
    after: PostPublishedListCursor | undefined,
    search: string,
  ) => Promise<PostListPage>

  publish: (
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) => Promise<Entry | undefined>

  update: (
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) => Promise<Entry | undefined>

  updateCompiled: (
    id: string,
    render: PostRenderInput,
    expectedVersion: number,
  ) => Promise<void>
}

type DetailRow = {
  contentJson: CompiledMarkdownNode[] | null
  sourceHash: null | string
} & EditorRow

interface EditorRow extends SummaryRow {
  compilerVersion: null | number
  contentMd: string
  version: number
}

interface SummaryRow {
  authorAvatarUrl: null | string
  authorDisplayName: null | string
  authorId: string
  commentCount: number
  createdAt: Date
  description: null | string
  id: string
  likeCount: number
  publishedAt: Date | null
  slug: string
  status: PostStatus
  tags: string[]
  title: string
  updatedAt: Date
}

@Injectable()
export class PostsRepository implements PostsRepositoryPort {
  constructor(@Inject(DATABASE) private readonly db: BlogDatabase) {}

  async create(input: PostCreateInput, limit: number) {
    return this.db.transaction(async (tx) => {
      const { render, tags: tagNames, ...entryInput } = input

      // Only the author's quota row is locked; content writes never lock the
      // profile row and never count the whole entries table.
      await tx
        .insert(authorQuotas)
        .values({ userId: entryInput.authorId })
        .onConflictDoNothing({ target: authorQuotas.userId })

      const [quota] = await tx
        .select({ entryCount: authorQuotas.entryCount })
        .from(authorQuotas)
        .where(eq(authorQuotas.userId, entryInput.authorId))
        .for('update')

      if (!quota) {
        throw new Error('Author quota row returned no row')
      }

      if (quota.entryCount >= limit) {
        return undefined
      }

      const [entry] = await tx.insert(entries).values(entryInput).returning()

      if (!entry) {
        throw new Error('Entry insert returned no row')
      }

      await upsertRender(tx, entry.id, render)
      await syncTags(tx, entry.id, tagNames)

      await tx
        .update(authorQuotas)
        .set({ entryCount: sql`${authorQuotas.entryCount} + 1` })
        .where(eq(authorQuotas.userId, entryInput.authorId))

      return entry
    })
  }

  async delete(id: string) {
    await this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(entries)
        .set({
          deletedAt: sql`now()`,
          version: sql`${entries.version} + 1`,
        })
        .where(and(eq(entries.id, id), isNull(entries.deletedAt)))
        .returning({ authorId: entries.authorId })

      if (!deleted) {
        return
      }

      await tx
        .update(authorQuotas)
        .set({
          entryCount: sql`greatest(${authorQuotas.entryCount} - 1, 0)`,
        })
        .where(eq(authorQuotas.userId, deleted.authorId))
    })
  }

  async findExistingSlugs(slugs: string[], excludeId?: string) {
    if (slugs.length === 0) {
      return []
    }

    const rows = await this.db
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

    return rows.map(row => row.slug)
  }

  async getById(id: string) {
    const [post] = await this.db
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

    return post ? mapEditor(post) : undefined
  }

  async getBySlug(slug: string) {
    const [post] = await this.db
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

    return post ? mapDetail(post) : undefined
  }

  async listByAuthor(
    authorId: string,
    limit: number,
    after?: PostAuthorListCursor,
  ) {
    const cursorCondition: SQL | undefined = after
      ? or(
          lt(entries.updatedAt, after.updatedAt),
          and(
            eq(entries.updatedAt, after.updatedAt),
            lt(entries.id, after.id),
          ),
        )
      : undefined

    const rows = await this.db
      .select(summaryColumns)
      .from(entries)
      .leftJoin(profiles, eq(entries.authorId, profiles.userId))
      .where(
        and(
          eq(entries.kind, 'post'),
          eq(entries.authorId, authorId),
          isNull(entries.deletedAt),
          cursorCondition,
        ),
      )
      .orderBy(desc(entries.updatedAt), desc(entries.id))
      .limit(limit + 1)

    const hasMore = rows.length > limit
    const items = (hasMore ? rows.slice(0, limit) : rows).map(mapSummary)
    const last = items.at(-1)

    return {
      items,
      nextCursor:
        hasMore && last ? encodeAuthorCursor(last.updatedAt, last.id) : null,
    }
  }

  async listPublished(
    limit: number,
    after: PostPublishedListCursor | undefined,
    search: string,
  ) {
    const pattern = `%${escapeLike(search)}%`
    const matchesSearch = search
      ? or(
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
      : undefined

    const cursorCondition: SQL | undefined = after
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

    const rows = await this.db
      .select(summaryColumns)
      .from(entries)
      .leftJoin(profiles, eq(entries.authorId, profiles.userId))
      .where(
        and(
          eq(entries.kind, 'post'),
          eq(entries.status, 'published'),
          isNull(entries.deletedAt),
          matchesSearch,
          cursorCondition,
        ),
      )
      .orderBy(
        desc(entries.publishedAt),
        desc(entries.createdAt),
        desc(entries.id),
      )
      .limit(limit + 1)

    const hasMore = rows.length > limit
    const items = (hasMore ? rows.slice(0, limit) : rows).map(mapSummary)
    const last = items.at(-1)

    return {
      items,
      nextCursor:
        hasMore && last && last.publishedAt
          ? encodePublishedCursor(last.publishedAt, last.createdAt, last.id)
          : null,
    }
  }

  async publish(
    id: string,
    expectedVersion: number,
    publishedAt: Date,
    editedBy?: string,
  ) {
    const [post] = await this.db
      .update(entries)
      .set({
        ...(editedBy === undefined ? {} : { lastEditedBy: editedBy }),
        publishedAt,
        status: 'published',
        version: sql`${entries.version} + 1`,
      })
      .where(
        and(
          eq(entries.id, id),
          eq(entries.kind, 'post'),
          eq(entries.version, expectedVersion),
          isNull(entries.deletedAt),
        ),
      )
      .returning()

    return post
  }

  async update(
    id: string,
    expectedVersion: number,
    patch: PostUpdatePatch,
    editedBy?: string,
  ) {
    return this.db.transaction(async (tx) => {
      const { render, tags: tagNames, ...entryPatch } = patch
      const [post] = await tx
        .update(entries)
        .set({
          ...entryPatch,
          ...(editedBy === undefined ? {} : { lastEditedBy: editedBy }),
          version: sql`${entries.version} + 1`,
        })
        .where(
          and(
            eq(entries.id, id),
            eq(entries.kind, 'post'),
            eq(entries.version, expectedVersion),
            isNull(entries.deletedAt),
          ),
        )
        .returning()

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
    await this.db.transaction(async (tx) => {
      // Share-lock the entry row so a concurrent content write cannot commit
      // between the version check and replacing the render cache.
      const [entry] = await tx
        .select({ id: entries.id })
        .from(entries)
        .where(
          and(
            eq(entries.id, id),
            eq(entries.kind, 'post'),
            eq(entries.version, expectedVersion),
            isNull(entries.deletedAt),
          ),
        )
        .for('share')

      if (!entry) {
        return
      }

      await upsertRender(tx, id, render)
    })
  }
}

function encodeAuthorCursor(updatedAt: Date, id: string) {
  return `${updatedAt.toISOString()}_${id}`
}

function encodePublishedCursor(
  publishedAt: Date,
  createdAt: Date,
  id: string,
) {
  return `${publishedAt.toISOString()}_${createdAt.toISOString()}_${id}`
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, character => `\\${character}`)
}

function mapDetail(row: DetailRow): PostDetailRecord {
  return {
    ...mapEditor(row),
    contentJson: row.contentJson,
    sourceHash: row.sourceHash,
  }
}

function mapEditor(row: EditorRow): PostEditorRecord {
  return {
    ...mapSummary(row),
    compilerVersion: row.compilerVersion,
    contentMd: row.contentMd,
    version: row.version,
  }
}

function mapSummary(row: SummaryRow): PostSummaryRecord {
  return {
    author: {
      avatarUrl: row.authorAvatarUrl,
      displayName: row.authorDisplayName,
      id: row.authorId,
    },

    commentCount: Number(row.commentCount),
    createdAt: row.createdAt,
    description: row.description,
    id: row.id,
    likeCount: Number(row.likeCount),
    publishedAt: row.publishedAt,
    slug: row.slug,
    status: row.status,
    tags: row.tags,
    title: row.title,
    updatedAt: row.updatedAt,
  }
}

async function syncTags(tx: Transaction, entryId: string, tagNames: string[]) {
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

async function upsertRender(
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
