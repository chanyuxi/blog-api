import { uuid } from 'drizzle-orm/pg-core'

import { boostColumns, boostConstraints } from './boosts'
import { entries } from './entries'
import { app } from './schema'

export const entryBoosts = app.table('entry_boosts', {
  ...boostColumns(),
  entryId: uuid('entry_id').notNull().references(() => entries.id, { onDelete: 'cascade' }),
}, table => boostConstraints('entry_boosts', table.entryId, table))
