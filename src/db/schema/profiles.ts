import { USER_ROLES } from '@chanyuxi/blog-contracts/auth'
import { MAX_PROFILE_BIO_LENGTH } from '@chanyuxi/blog-contracts/profiles'
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import { DEFAULT_USER_ROLE } from '@/shared/constants/user-roles'

import { appSchema } from './app'
import { authUser } from './auth'

// Roles are stored app-side, never inside client-controlled metadata (which users
// can edit), and joined by user id when authorizing requests.
export const userRole = appSchema.enum('user_role', USER_ROLES)

export const profiles = appSchema.table(
  'profiles',
  {
    avatarUrl: text('avatar_url'),
    bio: text('bio'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    displayName: text('display_name'),

    // The profile setup completion time replaces a boolean flag so the gate is
    // explicit and can also be used for reporting.
    profileCompletedAt: timestamp('profile_completed_at', {
      withTimezone: true,
    }),
    role: userRole('role').default(DEFAULT_USER_ROLE).notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    // Matches the Better Auth user UUID and cascades when the account is deleted.
    userId: uuid('user_id')
      .primaryKey()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },
  table => [
    // At most one owner can exist across the whole deployment.
    uniqueIndex('profiles_single_owner_idx')
      .on(table.role)
      .where(sql`${table.role} = 'owner'`),
    index('profiles_display_name_trgm_idx').using(
      'gin',
      table.displayName.op('gin_trgm_ops'),
    ),
    check(
      'profiles_bio_length_check',
      sql`${table.bio} is null or char_length(${table.bio}) <= ${sql.raw(String(MAX_PROFILE_BIO_LENGTH))}`,
    ),
  ],
)

export type UserProfile = typeof profiles.$inferSelect
