import type { Database } from 'bun:sqlite'

/** A recording's `dropped_frames`: audio frames lost while it recorded (the computer fell behind), 0 for a clean take. Idempotent. */
export function addRecordingDroppedFrames(db: Database): void {
  const exists = db
    .query<{ name: string }, []>(
      "SELECT name FROM pragma_table_info('mixing_recordings') WHERE name = 'dropped_frames'",
    )
    .get()
  if (exists) return
  db.run(
    'ALTER TABLE mixing_recordings ADD COLUMN dropped_frames INTEGER NOT NULL DEFAULT 0',
  )
}
