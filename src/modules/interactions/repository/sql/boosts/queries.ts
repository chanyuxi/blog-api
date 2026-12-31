import type { Database, DatabaseExecutor, Transaction } from '@/db'
import type { BoostCursor, BoostTarget } from '@/shared/boosts/interface'

import { COMMENT_BOOST_PREVIEW_SIZE } from '@chanyuxi/blog-contracts/interactions'
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'

import { commentBoosts, entries, entryBoosts, entryComments, profiles } from '@/db/schema/app'
import { boostCursor } from '@/shared/boosts/pagination'
import { descendingPage } from '@/shared/pagination/condition'

import { selectActiveRoot } from '../comments/queries'
import { isPublishedPost, lockPublishedPost, publishedPostCondition } from '../queries'

export function boostTable({ commentId, id }: BoostTarget) {
  return commentId
    ? { condition: eq(commentBoosts.commentId, commentId), table: commentBoosts }
    : { condition: eq(entryBoosts.entryId, id), table: entryBoosts }
}

export async function isVisibleTarget(tx: Transaction, { commentId, id }: BoostTarget) {
  if (!await isPublishedPost(tx, id)) {
    return false
  }

  return !commentId || (await selectActiveRoot(tx, id, commentId)).length > 0
}

export async function lockBoostTarget(tx: Transaction, { commentId, id }: BoostTarget) {
  if (!await lockPublishedPost(tx, id, commentId ? 'share' : 'no key update')) {
    return false
  }

  if (!commentId) {
    return true
  }

  const [root] = await selectActiveRoot(tx, id, commentId).for('no key update')

  return root !== undefined
}

export async function selectBoostCount(tx: Transaction, target: BoostTarget) {
  const { condition, table } = boostTable(target)
  const [row] = await tx.select({ total: sql`count(*)`.mapWith(Number) }).from(table).where(condition)

  return row!.total
}

export function selectBoosts(
  db: DatabaseExecutor, target: BoostTarget, take: number, after?: BoostCursor, authorId?: string,
) {
  const { condition, table } = boostTable(target)
  const page = descendingPage(boostCursor(target).keys, table, after)

  return db.select(boostColumns(table)).from(table)
    .leftJoin(profiles, eq(profiles.userId, table.authorId))
    .where(and(condition, page.condition, authorId ? eq(table.authorId, authorId) : undefined))
    .orderBy(...page.orderBy)
    .limit(take)
}

export function selectCommentBoosts(db: Database, entryId: string, rootIds: string[], viewerId?: string) {
  const preview = db.select({ id: commentBoosts.id })
    .from(commentBoosts)
    .where(eq(commentBoosts.commentId, entryComments.id))
    .orderBy(desc(commentBoosts.createdAt), desc(commentBoosts.id))
    .limit(COMMENT_BOOST_PREVIEW_SIZE + 1)
    .as('preview')

  const ids = db.select({ id: preview.id })
    .from(entryComments)
    .innerJoinLateral(preview, sql`true`)
    .where(inArray(entryComments.id, rootIds))

  // A viewer outside the preview sorts after the lookahead row. UNION removes duplicates.
  const selected = viewerId
    ? ids.union(db.select({ id: commentBoosts.id }).from(commentBoosts)
        .where(and(inArray(commentBoosts.commentId, rootIds), eq(commentBoosts.authorId, viewerId))))
    : ids

  return db.select({ ...boostColumns(commentBoosts), commentId: commentBoosts.commentId })
    .from(commentBoosts)
    .innerJoin(entryComments, eq(entryComments.id, commentBoosts.commentId))
    .innerJoin(entries, eq(entries.id, entryComments.entryId))
    .leftJoin(profiles, eq(profiles.userId, commentBoosts.authorId))
    .where(and(
      publishedPostCondition(entryId),
      isNull(entryComments.deletedAt),
      isNull(entryComments.rootId),
      inArray(commentBoosts.id, selected),
    ))
    .orderBy(desc(commentBoosts.createdAt), desc(commentBoosts.id))
}

export async function selectViewerBoost(tx: Transaction, target: BoostTarget, authorId: string) {
  const [boost] = await selectBoosts(tx, target, 1, undefined, authorId)

  return boost ?? null
}

function boostColumns(table: typeof commentBoosts | typeof entryBoosts) {
  return {
    author: { avatarUrl: profiles.avatarUrl, displayName: profiles.displayName, id: table.authorId },
    body: table.body,
    createdAt: table.createdAt,
    id: table.id,
    updatedAt: table.updatedAt,
  }
}
