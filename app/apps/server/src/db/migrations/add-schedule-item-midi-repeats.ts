import { runOnce } from './runOnce'
import type { Database } from 'bun:sqlite'

/**
 * How many times a song item's MIDI file plays its tune (CH-375). The files
 * already in presentations play once, as before.
 */
export function addScheduleItemMidiRepeats(db: Database): void {
  runOnce(db, 'add_schedule_item_midi_repeats', () => {
    const exists = db
      .query<{ name: string }, []>('PRAGMA table_info(schedule_items)')
      .all()
      .some((column) => column.name === 'midi_repeats')
    if (!exists) {
      db.run(
        'ALTER TABLE schedule_items ADD COLUMN midi_repeats INTEGER NOT NULL DEFAULT 1',
      )
    }
  })
}
