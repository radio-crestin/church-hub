import { and, desc, eq, gte, lte } from 'drizzle-orm'

import { toSoundNote } from './toSoundNote'
import type { NoteQuery, SoundNote } from './types'
import { getDatabase } from '../../../db'
import { mixingSoundNotes as notes } from '../../../db/schema/mixing-sound-notes'

/** The notes every given filter matches, oldest first: the newest `limit` of them (all when left out). */
export function listSoundNotes(query: NoteQuery): SoundNote[] {
  const where = and(
    query.strip === undefined ? undefined : eq(notes.strip, query.strip),
    query.songId === undefined ? undefined : eq(notes.songId, query.songId),
    query.performerId === undefined
      ? undefined
      : eq(notes.performerId, query.performerId),
    query.bandId === undefined ? undefined : eq(notes.bandId, query.bandId),
    query.bandSongId === undefined
      ? undefined
      : eq(notes.bandSongId, query.bandSongId),
    query.roomId === undefined ? undefined : eq(notes.roomId, query.roomId),
    query.from === undefined ? undefined : gte(notes.at, new Date(query.from)),
    query.to === undefined ? undefined : lte(notes.at, new Date(query.to)),
  )
  const select = getDatabase()
    .select()
    .from(notes)
    .where(where)
    .orderBy(desc(notes.at), desc(notes.createdAt))
  const rows =
    query.limit === undefined ? select.all() : select.limit(query.limit).all()
  return rows.reverse().map(toSoundNote)
}
