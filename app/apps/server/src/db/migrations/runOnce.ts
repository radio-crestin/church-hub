import type { Database } from 'bun:sqlite'

/**
 * Runs a data upgrade once per database, remembered under `key` in
 * app_settings (never synced). An upgrade that writes synced rows (a role's
 * permissions) must not run on every boot: on a church's device whose
 * rows come from the church, each boot would queue a change that device
 * may not send, refused and put back by downloading the whole library.
 */
export function runOnce(db: Database, key: string, upgrade: () => void): void {
  const done = db
    .query<{ count: number }, [string]>(
      'SELECT COUNT(*) AS count FROM app_settings WHERE key = ?',
    )
    .get(key)?.count
  if (done) return
  upgrade()
  db.run(
    'INSERT OR REPLACE INTO app_settings (key, value, created_at, updated_at) VALUES (?, ?, unixepoch(), unixepoch())',
    [key, JSON.stringify({ success: true })],
  )
}
