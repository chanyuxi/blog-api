import type { Database } from '@/db'

import { eq } from 'drizzle-orm'

import { profiles } from '@/db/schema/app'

export function selectAvatarOwner(db: Database, url: string) {
  return db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(eq(profiles.avatarUrl, url))
    .limit(1)
}

export function selectProfile(db: Database, userId: string) {
  return db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1)
}

export function selectRole(db: Database, userId: string) {
  return db
    .select({ role: profiles.role })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1)
}
