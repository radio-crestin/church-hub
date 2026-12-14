import { isSyncing } from './isSyncing'
import { queueSeededUser } from './queueSeededUser'
import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import { DEFAULT_ACCOUNTS } from '../../service/users/defaultAccounts'
import type { Permission } from '../../service/users/types'

/**
 * Permissions a default account gained after it was first seeded (#462).
 * A new install seeds the account with them (its `permissions` list); one
 * that already has the account gets each here once.
 */
const ADDED_PERMISSIONS: Record<
  (typeof DEFAULT_ACCOUNTS)[number]['key'],
  readonly Permission[]
> = {
  public: [],
  worship_team: [
    'control_room.view',
    'displays.view',
    'chat.use',
    'control_room.propose',
  ],
}

/**
 * Grants each added permission to the default account this database has,
 * once (seedOnce): one the church took away later stays away. An install
 * that syncs sends the account to its church as an edit (dated now), so its
 * other devices get it too; one that doesn't keeps the seeded date, and the
 * church's copy wins when it joins.
 */
export function grantDefaultAccountPermissions(db: Database): void {
  db.transaction(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      for (const permission of ADDED_PERMISSIONS[account.key]) {
        seedOnce(db, `user_permission:${account.key}:${permission}`, () => {
          if (grant(db, account.uuid, permission) && isSyncing(db)) {
            sendToChurch(db, account.uuid)
          }
        })
      }
    }
  })()
}

/** Whether the account is here and lacked the permission. */
function grant(db: Database, uuid: string, permission: Permission): boolean {
  return (
    withTriggersSuppressed(() =>
      db.run(
        `INSERT OR IGNORE INTO user_permissions (user_id, permission)
         SELECT id, ? FROM users WHERE uuid = ?`,
        [permission, uuid],
      ),
    ).changes > 0
  )
}

function sendToChurch(db: Database, uuid: string): void {
  withTriggersSuppressed(() =>
    db.run('UPDATE users SET updated_at = unixepoch() WHERE uuid = ?', [uuid]),
  )
  queueSeededUser(db, uuid)
}
