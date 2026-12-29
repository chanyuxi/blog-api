import type { GetColumnData } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'

import { desc, sql } from 'drizzle-orm'

export function descendingPage<
  Key extends string,
  Columns extends Record<'id' | Key, AnyPgColumn>,
>(
  keys: readonly Key[],
  columns: Columns,
  after?: { [K in 'id' | Key]: GetColumnData<Columns[K], 'raw'> },
) {
  const fields = keys.map(key => columns[key])
  const orderBy = fields.map(column => desc(column))

  if (!after) {
    return { condition: undefined, orderBy }
  }

  const id = sql.param(after.id, columns.id)
  const values = keys.map((key) => {
    const column = columns[key]
    const value = after[key]
    const param = sql.param(value, column)

    if (!(value instanceof Date)) {
      return param
    }

    // Cursors store milliseconds. Recover the exact timestamp by primary key
    // only while it still matches the cursor, falling back if moved or deleted.
    return sql`coalesce((
      select ${column} from ${column.table}
      where ${columns.id} = ${id}
        and date_trunc('milliseconds', ${column}) = ${param}
    ), ${param})`
  })

  // A PostgreSQL row comparison follows the same key order as ORDER BY.
  const condition = sql`(${sql.join(fields, sql`, `)}) < (${sql.join(values, sql`, `)})`

  return { condition, orderBy }
}
