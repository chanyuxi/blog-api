export interface CommentAuthorRecord {
  avatarUrl: null | string
  displayName: null | string
  id: string
}

export interface CommentCreateInput {
  authorId: string
  body: string
  entryId: string
  parentId: null | string
}

export interface CommentCursor {
  createdAt: Date
  id: string
}

export interface CommentRecord {
  author: CommentAuthorRecord
  authorId: string
  body: string
  createdAt: Date
  deletedAt: Date | null
  entryId: string
  id: string
  parentId: null | string
  updatedAt: Date
}

export interface CommentsRepositoryPort {
  createComment: (input: CommentCreateInput) => Promise<string>
  findActiveRootComment: (
    entryId: string,
    commentId: string,
  ) => Promise<{ id: string } | undefined>
  findPublishedEntryIdBySlug: (slug: string) => Promise<string | undefined>
  getCommentById: (commentId: string) => Promise<CommentRecord | undefined>
  listReplies: (
    entryId: string,
    parentIds: string[],
  ) => Promise<CommentRecord[]>
  listTopLevelComments: (
    entryId: string,
    limit: number,
    after?: CommentCursor,
  ) => Promise<CommentRecord[]>
  softDeleteComment: (entryId: string, commentId: string) => Promise<void>
}
