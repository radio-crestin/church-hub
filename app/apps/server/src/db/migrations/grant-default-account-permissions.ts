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
 * once (seedOnce): one the church took away later stays away. Like the
 * account's own seed, it is not queued for sync (its triggers off): every
 * device of a church grants it on its upgrade.
 */
export function grantDefaultAccountPermissions(db: Database): void {
  db.transaction(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      for (const permission of ADDED_PERMISSIONS[account.key]) {
        seedOnce(db, `user_permission:${account.key}:${permission}`, () =>
          withTriggersSuppressed(() =>
            db.run(
              `INSERT OR IGNORE INTO user_permissions (user_id, permission)
               SELECT id, ? FROM users WHERE uuid = ?`,
              [permission, account.uuid],
            ),
          ),
        )
      }
    }
  })()
}
