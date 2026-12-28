import { pgSchema } from 'drizzle-orm/pg-core'

// Better Auth owns `auth`; app-owned business data lives in `app`.
export const auth = pgSchema('auth')
