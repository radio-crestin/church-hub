import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import { DEFAULT_ACCOUNTS } from '../../service/users/defaultAccounts'
import type { Permission } from '../../service/users/types'
import { PAGE_PERMISSIONS_SINCE } from '../../service/users/upgradePermissions'

interface AddedPermission {
  permission: Permission
  /**
   * When the app first had it (unix seconds). An account edited since may
   * have had it taken away on purpose, on this device or another, so it is
   * not granted there.
   */
  since: number
}

/**
 * 2026-12-14 00:00 UTC: presentations, the chat, proposals and the screens
 * for Worship team.
 */
const WORSHIP_TEAM_FOLLOWS_SERVICE = 1797206400

function added(since: number, permissions: Permission[]): AddedPermission[] {
  return permissions.map((permission) => ({ permission, since }))
}

/**
 * Permissions a default account gained after it was first seeded (#462).
 * A new install seeds the account with them (its `permissions` list); one
 * that already has the account gets each here once.
 */
const ADDED_PERMISSIONS: Record<
  (typeof DEFAULT_ACCOUNTS)[number]['key'],
  readonly AddedPermission[]
> = {
  public: [],
  worship_team: [
    ...added(WORSHIP_TEAM_FOLLOWS_SERVICE, [
      'programs.create',
      'programs.edit',
      'control_room.view',
      'displays.view',
      'chat.use',
      'control_room.propose',
    ]),
    // Music, Livestream, Live translation and Mixing, a permission each.
    ...added(PAGE_PERMISSIONS_SINCE, [
      'music.use',
      'livestream.use',
      'live_translation.use',
      'mixing.use',
    ]),
  ],
}

/**
 * Grants each added permission to the default account this database has,
 * once (seedOnce): one the church took away later stays away. Only on this
 * device: the account keeps its date and goes nowhere, since every device
 * grants it on its own update, and a newer edit of the church's, pulled
 * later, still wins over it. An account edited since the permission
 * existed is left as it is.
 */
export function grantDefaultAccountPermissions(db: Database): void {
  db.transaction(() => {
    for (const account of DEFAULT_ACCOUNTS) {
      for (const { permission, since } of ADDED_PERMISSIONS[account.key]) {
        seedOnce(db, `user_permission:${account.key}:${permission}`, () =>
          withTriggersSuppressed(() =>
            db.run(
              `INSERT OR IGNORE INTO user_permissions (user_id, permission)
               SELECT id, ? FROM users WHERE uuid = ? AND updated_at < ?`,
              [permission, account.uuid, since],
            ),
          ),
        )
      }
    }
  })()
}
