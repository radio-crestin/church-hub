import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'

/**
 * The chat with the worship team (`chat.use`), once, for every account
 * that can run the projection (`control_room.control`). Roles get it from
 * their templates (seed.ts). Not queued for sync, like the other seeds:
 * every device of a church grants it on its upgrade.
 */
export function grantChatToPresenters(db: Database): void {
  seedOnce(db, 'user_permission:presenters:chat.use', () =>
    withTriggersSuppressed(() =>
      db.run(
        `INSERT OR IGNORE INTO user_permissions (user_id, permission)
         SELECT DISTINCT user_id, 'chat.use' FROM user_permissions
          WHERE permission = 'control_room.control'`,
      ),
    ),
  )
}
