import type { Database } from 'bun:sqlite'

/**
 * Adds `schedule_items.note`: words for those who run the presentation, shown
 * on no screen (CH-488). Idempotent: safe on every boot.
 */
export function addScheduleItemNote(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(schedule_items)')
    .all()
  if (columns.some((column) => column.name === 'note')) return
  db.run('ALTER TABLE schedule_items ADD COLUMN note TEXT')
}
