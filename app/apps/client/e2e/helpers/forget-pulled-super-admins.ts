import { withDatabase } from './plain-secrets'
import { TEST_DB_PATH } from '../../playwright.config'

/**
 * Removes the super admins a cloud church brought down to this worker's
 * server, named `${prefix}…`. The app never deletes a super admin, and the
 * test databases outlive a run, so they would otherwise stand before the
 * server's own "Super Admin" in every later users list.
 */
export function forgetPulledSuperAdmins(prefix: string): void {
  withDatabase(TEST_DB_PATH, (db) => {
    db.exec('PRAGMA busy_timeout = 5000')
    const pulled = db
      .prepare(
        "SELECT id FROM users WHERE is_super_admin = 1 AND name LIKE ? || '%' AND name <> 'Super Admin'",
      )
      .all(prefix) as { id: number }[]
    for (const { id } of pulled) {
      db.prepare('DELETE FROM user_permissions WHERE user_id = ?').run(id)
      db.prepare('DELETE FROM users WHERE id = ?').run(id)
    }
  })
}
