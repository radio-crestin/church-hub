import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

import { users } from './auth'

/**
 * Sign-ins that others on the network may have read, or that live on a page
 * they could change (service/device-sign-ins). This computer only, never
 * synced; only each token's SHA-256 is kept.
 */
export const deviceSignIns = sqliteTable(
  'device_sign_ins',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['old', 'device'] }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp' }),
  },
  (table) => [index('idx_device_sign_ins_user').on(table.userId)],
)
