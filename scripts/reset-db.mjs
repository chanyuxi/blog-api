import console from 'node:console'
import process from 'node:process'
import { createInterface } from 'node:readline/promises'

import { Client } from 'pg'

async function confirmReset({ database, host, port }) {
  if (!process.stdin.isTTY) {
    throw new Error('Database reset requires confirmation in an interactive terminal.')
  }

  const prompt = createInterface({ input: process.stdin, output: process.stdout })

  try {
    console.warn(`This permanently deletes all blog and account data in "${database}" on ${host}:${port}.`)
    console.warn('Table definitions and migration history will be preserved.')
    const confirmation = `RESET ${database}`
    const answer = await prompt.question(`Type "${confirmation}" to continue: `)

    if (answer !== confirmation) {
      throw new Error('Reset cancelled.')
    }
  }
  finally {
    prompt.close()
  }
}

async function resetDatabase() {
  const connectionString = process.env.DATABASE_URL

  if (!connectionString) {
    throw new Error('DATABASE_URL is required to reset the database.')
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Database reset is disabled in production.')
  }

  const client = new Client({ connectionString, connectionTimeoutMillis: 5000, lock_timeout: 5000 })

  await confirmReset(client)
  await client.connect()

  try {
    await client.query('BEGIN')
    // Keep the scope explicit. A foreign key from another table must abort the reset.
    await client.query(`
      TRUNCATE TABLE
        app.comment_boosts,
        app.comment_likes,
        app.entry_boosts,
        app.entry_comments,
        app.entry_hashtags,
        app.entry_likes,
        app.entry_renders,
        app.entries,
        app.hashtags,
        app.profiles,
        app.site_counters,
        app.site_metrics_daily,
        auth.account,
        auth.session,
        auth."user",
        auth.verification
      RESTART IDENTITY RESTRICT
    `)

    // The user and post triggers update these rows in place.
    await client.query(`
      INSERT INTO app.site_counters (name, value)
      VALUES ('published_posts', 0), ('users', 0)
    `)

    await client.query('COMMIT')
  }
  catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
  finally {
    await client.end()
  }

  console.log('Blog and account data cleared. Site counters reset to zero.')
}

try {
  await resetDatabase()
}
catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
