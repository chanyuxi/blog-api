import { uuid } from 'drizzle-orm/pg-core'

import { boostColumns, boostConstraints } from './boosts'
import { entryComments } from './entry-comments'
import { app } from './schema'

export const commentBoosts = app.table(
  'comment_boosts',
  {
    ...boostColumns(),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => entryComments.id, { onDelete: 'cascade' }),
  },
  table => boostConstraints('comment_boosts', table.commentId, table),
)
