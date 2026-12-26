import type { Database } from 'bun:sqlite'

/**
 * A screen shows on one or more displays (CH-385): `monitor_names`, a JSON
 * list, takes the place of the one `monitor_name`. The display a screen had
 * becomes its list of one; a screen that had none (automatic) keeps none.
 * Idempotent.
 */
export function addScreenMonitorNames(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(screens)')
    .all()
    .map((column) => column.name)
  db.transaction(() => {
    if (!columns.includes('monitor_names')) {
      db.run(
        "ALTER TABLE screens ADD COLUMN monitor_names TEXT NOT NULL DEFAULT '[]'",
      )
    }
    if (columns.includes('monitor_name')) {
      db.run(
        'UPDATE screens SET monitor_names = json_array(monitor_name) WHERE monitor_name IS NOT NULL',
      )
      db.run('ALTER TABLE screens DROP COLUMN monitor_name')
    }
  })()
}
