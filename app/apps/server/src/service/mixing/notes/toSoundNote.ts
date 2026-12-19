import type { NoteKind, SoundNote } from './types'
import type { mixingSoundNotes } from '../../../db/schema/mixing-sound-notes'

/** A note as the tools return it, from its row. */
export function toSoundNote(
  row: typeof mixingSoundNotes.$inferSelect,
): SoundNote {
  return {
    id: row.id,
    kind: row.kind as NoteKind,
    text: row.text,
    why: row.why,
    event: row.event,
    author: row.author as SoundNote['author'],
    agent: row.agentName,
    at: row.at.getTime(),
    date: row.at.toISOString(),
    strip: row.strip,
    songId: row.songId,
    performerId: row.performerId,
    bandId: row.bandId,
    bandSongId: row.bandSongId,
    roomId: row.roomId,
    createdAt: row.createdAt.getTime(),
    editedAt: row.editedAt?.getTime() ?? null,
  }
}
