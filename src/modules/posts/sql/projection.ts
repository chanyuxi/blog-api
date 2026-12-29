import type {
  PostDetailRecord,
  PostEditorRecord,
  PostSummaryRecord,
} from '../interface'
import type { selectDetail, selectEditor, selectPublished } from './queries'

type DetailRow = Awaited<ReturnType<typeof selectDetail>>[number]
type EditorRow = Awaited<ReturnType<typeof selectEditor>>[number]
type SummaryRow = Awaited<ReturnType<typeof selectPublished>>[number]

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
    status: row.status,
    tags: row.tags,
    title: row.title,
    updatedAt: row.updatedAt,
  }
}
