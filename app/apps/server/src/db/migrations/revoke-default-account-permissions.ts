import {
  type BuiltInPermission,
  DEFAULT_ACCOUNTS,
} from '@church-hub/permissions'

import { WORSHIP_TEAM_FOLLOWS_SERVICE } from './grant-default-account-permissions'
import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'

interface RemovedPermission {
  permission: BuiltInPermission
  /**
   * When the account was given it (unix seconds). An account the church
   * edited since kept it on purpose, so it keeps it.
   */
  grantedAt: number
}

/**
 * Permissions a default account had and no longer has. A new install seeds
 * the account without them; one that already has it loses each here once.
 */
const REMOVED_PERMISSIONS: Record<
  (typeof DEFAULT_ACCOUNTS)[number]['key'],
  readonly RemovedPermission[]
> = {
  public: [],
  // Proposes changes to presentations instead (programs.propose); the
  // Worship team lead makes them.
  worship_team: [
    { permission: 'programs.create', grantedAt: WORSHIP_TEAM_FOLLOWS_SERVICE },
    { permission: 'programs.edit', grantedAt: WORSHIP_TEAM_FOLLOWS_SERVICE },
  ],
  worship_team_lead: [],
}

/**
 * Takes each removed permission from the default account this database
 * has, once (seedOnce): one the church gives back later stays. Only on this
 * device, like the grants (grant-default-account-permissions): the account
 * keeps its date, every device takes it on its own update, and a newer edit
 * of the church's, pulled later, still wins. An account edited since it
 * was given the permission is left as it is.
 */
export function revokeDefaultAccountPermissions(db: Database): void {
  db.transaction(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      for (const { permission, grantedAt } of REMOVED_PERMISSIONS[
        account.key
      ]) {
        seedOnce(
          db,
          `user_permission_removed:${account.key}:${permission}`,
          () =>
            withTriggersSuppressed(() =>
              db.run(
                `DELETE FROM user_permissions
                  WHERE permission = ?
                    AND user_id IN (SELECT id FROM users
                                     WHERE uuid = ? AND updated_at < ?)`,
                [permission, account.uuid, grantedAt],
              ),
            ),
        )
      }
    }
  })()
}
