import { eq, type SQL } from 'drizzle-orm'

import { parseTempo } from './parseTempo'
import { getDatabase } from '../../../db'
import { mixingBandSongs } from '../../../db/schema/mixing-performers'
import { songs } from '../../../db/schema/songs'
import { emitMixingEvent } from '../mixingEvents'
import { moveBandSongNotes } from '../notes/moveBandSongNotes'

/**
 * Library songs about to be deleted (`which`, a condition on the songs
 * table): the bands' songs linked to them become sound-only ones with the
 * song's title, key and tempo (same id, same notes), so a band keeps its song
 * and nothing points at a song that's gone. Call it before the delete, while
 * the songs can still be read.
 */
export function detachLibrarySongs(which: SQL | undefined): void {
  const db = getDatabase()
  const linked = db
    .select({
      bandId: mixingBandSongs.bandId,
      id: mixingBandSongs.id,
      songId: mixingBandSongs.songId,
      createdAt: mixingBandSongs.createdAt,
      target: mixingBandSongs.target,
      title: songs.title,
      keyLine: songs.keyLine,
      tempo: songs.tempo,
    })
    .from(mixingBandSongs)
    .innerJoin(songs, eq(songs.id, mixingBandSongs.songId))
    .where(which)
    .all()
  if (linked.length === 0) return
  // No transaction of its own: a song replacement calls it inside one.
  for (const song of linked) {
    const row = {
      songId: null,
      name: song.title,
      songKey: song.keyLine?.trim() || null,
      tempoBpm: parseTempo(song.tempo),
      target: song.target,
    }
    db.insert(mixingBandSongs)
      .values({
        id: song.id,
        bandId: song.bandId,
        createdAt: song.createdAt,
        ...row,
      })
      .onConflictDoUpdate({
        target: [mixingBandSongs.bandId, mixingBandSongs.id],
        set: row,
      })
      .run()
    moveBandSongNotes(song.bandId, song.songId as number, song.id)
  }
  emitMixingEvent({ type: 'performers' })
  emitMixingEvent({ type: 'notes' })
}
