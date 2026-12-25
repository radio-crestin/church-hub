import { runOnce } from './runOnce'
import type { Database } from 'bun:sqlite'

/**
 * How a song item's MIDI file plays with its tune repeated until the last
 * slide, and whether it does (CH-375). The files already in presentations play
 * once, as before. `midi_repeats` was only in builds before the release.
 */
export function addScheduleItemMidiRepeated(db: Database): void {
  runOnce(db, 'add_schedule_item_midi_repeated', () => {
    const columns = db
      .query<{ name: string }, []>('PRAGMA table_info(schedule_items)')
      .all()
      .map((column) => column.name)
    if (!columns.includes('midi_repeated')) {
      db.run('ALTER TABLE schedule_items ADD COLUMN midi_repeated TEXT')
    }
    if (!columns.includes('midi_repeats_verses')) {
      db.run(
        'ALTER TABLE schedule_items ADD COLUMN midi_repeats_verses INTEGER NOT NULL DEFAULT 0',
      )
    }
    if (columns.includes('midi_repeats')) {
      db.run('ALTER TABLE schedule_items DROP COLUMN midi_repeats')
    }
  })
}
