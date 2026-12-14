import { queueSeededUser } from './queueSeededUser'
import type { Database } from 'bun:sqlite'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import {
  DEFAULT_ACCOUNTS,
  type DefaultAccount,
} from '../../service/users/defaultAccounts'

/**
 * Nobody's edit: seeded (dated 0) or topped up by an update (dated 1). Any
 * edit of the church's is dated by the clock, so it wins over both.
 */
const TOPPED_UP_AT = 1

/**
 * Gives each default account the permissions an update added to it (Worship
 * team the screens), while the church never edited it: one the church
 * changed keeps what it chose. Dated 1 and sent to the church, so its
 * devices that still hold the seeded copy (dated 0) take this one.
 */
export function topUpDefaultAccounts(db: Database): void {
  db.transaction(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      const userId = uneditedAccountId(db, account)
      if (userId === null) continue
      const missing = missingPermissions(db, userId, account)
      if (missing.length === 0) continue
      withTriggersSuppressed(() => grant(db, userId, missing))
      queueSeededUser(db, account.uuid)
    }
  })()
}

function uneditedAccountId(
  db: Database,
  account: DefaultAccount,
): number | null {
  return (
    db
      .query<{ id: number }, [string, number]>(
        'SELECT id FROM users WHERE uuid = ? AND updated_at <= ?',
      )
      .get(account.uuid, TOPPED_UP_AT)?.id ?? null
  )
}

function missingPermissions(
  db: Database,
  userId: number,
  account: DefaultAccount,
): string[] {
  const held = new Set(
    db
      .query<{ permission: string }, [number]>(
        'SELECT permission FROM user_permissions WHERE user_id = ?',
      )
      .all(userId)
      .map((row) => row.permission),
  )
  return account.permissions.filter((permission) => !held.has(permission))
}

function grant(db: Database, userId: number, permissions: string[]): void {
  for (const permission of permissions) {
    db.run(
      'INSERT OR IGNORE INTO user_permissions (user_id, permission) VALUES (?, ?)',
      [userId, permission],
    )
  }
  db.run('UPDATE users SET updated_at = ? WHERE id = ?', [TOPPED_UP_AT, userId])
}
