export interface PostLikesRepositoryPort {
  /** Record at most one like per user and entry, including on retries. */
  addLike: (entryId: string, userId: string) => Promise<void>

  /** Count all users who currently like this entry. */
  countLikes: (entryId: string) => Promise<number>

  /** Check whether this user currently likes the entry. */
  hasLike: (entryId: string, userId: string) => Promise<boolean>

  /** Check that the post is published and has not been soft-deleted. */
  isPublishedPost: (entryId: string) => Promise<boolean>

  /** Remove only this user's like, succeeding even when it is absent. */
  removeLike: (entryId: string, userId: string) => Promise<void>
}
