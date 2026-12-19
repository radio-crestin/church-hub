import type { SoundNote } from './types'
import { getDatabase } from '../../../db'
import { mixingSoundNotes } from '../../../db/schema/mixing-sound-notes'

/** Saves a note, new or changed. */
export function upsertSoundNote(note: SoundNote): void {
  const values = {
    kind: note.kind,
    text: note.text,
    why: note.why,
    event: note.event,
    author: note.author,
    agentName: note.agent,
    at: new Date(note.at),
    strip: note.strip,
    songId: note.songId,
    performerId: note.performerId,
    bandId: note.bandId,
    bandSongId: note.bandSongId,
    roomId: note.roomId,
    editedAt: note.editedAt === null ? null : new Date(note.editedAt),
  }
  getDatabase()
    .insert(mixingSoundNotes)
    .values({ ...values, id: note.id, createdAt: new Date(note.createdAt) })
    .onConflictDoUpdate({ target: mixingSoundNotes.id, set: values })
    .run()
}
