import type { SoundNoteRow } from './takeBandSongNotes'
import { getDatabase } from '../../../db'
import { mixingSoundNotes } from '../../../db/schema/mixing-sound-notes'
import { emitMixingEvent } from '../mixingEvents'

/** Puts notes taken moments ago back as they were (their ids and dates): a removed band song's Undo. */
export function insertSoundNoteRows(rows: SoundNoteRow[]): void {
  if (rows.length === 0) return
  getDatabase()
    .insert(mixingSoundNotes)
    .values(rows)
    .onConflictDoNothing()
    .run()
  emitMixingEvent({ type: 'notes' })
}
