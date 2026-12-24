import type { SourceSong } from '@church-hub/song-formats'

import { openLackingSongsFile } from './lackingSongsFile'
import type { Database } from 'bun:sqlite'
import { keepNotInLibrary, type SongVersionSuggestion } from '../../songs'
import type { SongSource } from '../types'

/** A song of a source the library lacks, as the last check classified it. */
export interface LackingSong extends SourceSong {
  /** 'similar': the library has a version of it under another title. */
  verdict: 'new' | 'similar'
  similar: SongVersionSuggestion[]
}

/** What a list shows of a lacking song: thousands are sent at once. */
export interface LackingSongSummary {
  id: string
  title: string
  sourceFilename: string | null
  hymnNumber: string | null
  book: string | null
  theme: string | null
  verdict: LackingSong['verdict']
}

function withFile<T>(sourceId: string, use: (db: Database) => T): T {
  const db = openLackingSongsFile(sourceId)
  try {
    return use(db)
  } finally {
    db.close()
  }
}

/**
 * Keeps the songs a check found the library lacks, so Song discovery shows
 * them at once instead of downloading and comparing the source again.
 */
export function saveLackingSongs(sourceId: string, songs: LackingSong[]): void {
  withFile(sourceId, (db) => {
    const insert = db.query(
      `INSERT INTO lacking_songs
         (id, title, source_filename, hymn_number, book, theme, verdict, song)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    db.transaction(() => {
      db.run('DELETE FROM lacking_songs')
      for (const song of songs) {
        const { title, metadata } = song.parsed
        insert.run(
          song.id,
          title,
          song.sourceFilename,
          metadata.hymnNumber,
          metadata.book ?? null,
          metadata.theme,
          song.verdict,
          JSON.stringify(song),
        )
      }
    }).immediate()
  })
}

/**
 * The songs the library still lacks, in the source's order: those added
 * since the check (by an import in Song discovery, say) are left out.
 */
export function listLackingSongs(source: SongSource): LackingSongSummary[] {
  const songs = withFile(
    source.id,
    (db) =>
      db
        .query(
          `SELECT id, title, source_filename AS sourceFilename,
                  hymn_number AS hymnNumber, book, theme, verdict
           FROM lacking_songs ORDER BY position`,
        )
        .all() as LackingSongSummary[],
  )
  return keepNotInLibrary(songs, {
    sourceId: source.id,
    nameIsEnough: !source.catalogue,
  })
}

/** These lacking songs in full, with their lyrics (an id with none is left out). */
export function readLackingSongs(
  sourceId: string,
  ids: readonly string[],
): LackingSong[] {
  return withFile(sourceId, (db) => {
    const byId = db.query('SELECT song FROM lacking_songs WHERE id = ?')
    return ids.flatMap((id) => {
      const row = byId.get(id) as { song: string } | null
      return row ? [JSON.parse(row.song) as LackingSong] : []
    })
  })
}

/** Lets go of these songs: the library has them now. */
export function dropLackingSongs(
  sourceId: string,
  ids: readonly string[],
): void {
  if (ids.length === 0) return
  withFile(sourceId, (db) => {
    const drop = db.query('DELETE FROM lacking_songs WHERE id = ?')
    db.transaction(() => {
      for (const id of ids) drop.run(id)
    }).immediate()
  })
}
