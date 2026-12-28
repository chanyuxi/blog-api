import { pgSchema } from 'drizzle-orm/pg-core'

// App-owned business data lives in its own schema; Better Auth owns `auth`.
export const app = pgSchema('app')
