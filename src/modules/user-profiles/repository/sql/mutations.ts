import type { UserProfilePatch } from '../../interface'
import type { Database } from '@/db'

import { eq, sql } from 'drizzle-orm'

import { profiles } from '@/db/schema/app'

export function updateProfile(
  db: Database,
  userId: string,
  patch: UserProfilePatch,
  name?: string,
) {
  return db
    .update(profiles)
    .set({
      ...patch,
      displayName: name === undefined
        ? undefined
        // `displayName` cannot be updated a second time; it should only be set when it is currently empty.
        : sql`coalesce(${profiles.displayName}, ${name})`,
    })
    .where(eq(profiles.userId, userId))
    .returning()
}
