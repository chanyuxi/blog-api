import { index, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core'

import { authUser } from '../auth'

import { entryComments } from './entry-comments'
import { app } from './schema'

export const commentLikes = app.table(
  'comment_likes',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => entryComments.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },
  table => [
    primaryKey({
      columns: [table.commentId, table.userId],
      name: 'comment_likes_pk',
    }),
    index('comment_likes_user_idx').on(table.userId),
  ],
)
