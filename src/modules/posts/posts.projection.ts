import type {
  PostDetailRecord,
  PostEditorRecord,
  PostSummaryRecord,
} from './posts.types'
import type { CompiledMarkdownNode } from '@chanyuxi/blog-contracts/markdown'
import type { PostStatus } from '@chanyuxi/blog-contracts/posts'

import { sql } from 'drizzle-orm'

import { entries, entryRenders, profiles } from '@/db/schema/app'

const tagNamesSql = sql<string[]>`coalesce((
  select array_agg(t.name order by et.position)
  from app.entry_tags et
  inner join app.tags t on t.id = et.tag_id
  where et.entry_id = ${entries.id}
), '{}')`

export const summaryColumns = {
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

export const editorColumns = {
  ...summaryColumns,
  compilerVersion: entryRenders.compilerVersion,
  contentMd: entries.contentMd,
  version: entries.version,
}

export const detailColumns = {
  ...editorColumns,
  contentJson: entryRenders.contentJson,
  sourceHash: entryRenders.sourceHash,
}

export interface DetailRow extends EditorRow {
  contentJson: CompiledMarkdownNode[] | null
  sourceHash: null | string
}

export interface EditorRow extends SummaryRow {
  compilerVersion: null | number
  contentMd: string
  version: number
}

export interface SummaryRow {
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

export function mapDetail(row: DetailRow): PostDetailRecord {
  return {
    ...mapEditor(row),
    contentJson: row.contentJson,
    sourceHash: row.sourceHash,
  }
}

export function mapEditor(row: EditorRow): PostEditorRecord {
  return {
    ...mapSummary(row),
    compilerVersion: row.compilerVersion,
    contentMd: row.contentMd,
    version: row.version,
  }
}

export function mapSummary(row: SummaryRow): PostSummaryRecord {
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
