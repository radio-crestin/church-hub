import type { SourceSong } from '@church-hub/song-formats'

import { hasLackingSongsFile, openLackingSongsFile } from './lackingSongsFile'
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
 * They come a batch at a time (a whole site's at once took 850 MB) and take
 * the last check's place together, once all are read. Returns how many.
 */
export async function saveLackingSongs(
  sourceId: string,
  batches: AsyncIterable<LackingSong[]>,
): Promise<number> {
  const db = openLackingSongsFile(sourceId)
  try {
    db.run('CREATE TEMP TABLE found AS SELECT * FROM lacking_songs LIMIT 0')
    const insert = db.query(
      `INSERT INTO found
         (position, id, title, source_filename, hymn_number, book, theme,
          verdict, song)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    let count = 0
    const insertAll = db.transaction((songs: LackingSong[]) => {
      for (const song of songs) {
        const { title, metadata } = song.parsed
        insert.run(
          ++count,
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
    })
    for await (const songs of batches) insertAll(songs)
    db.transaction(() => {
      db.run('DELETE FROM lacking_songs')
      db.run('INSERT INTO lacking_songs SELECT * FROM found')
    }).immediate()
    return count
  } finally {
    db.close()
  }
}

/**
 * The songs the library still lacks, in the source's order: those added
 * since the check (by an import in Song discovery, say) are left out.
 */
export function listLackingSongs(source: SongSource): LackingSongSummary[] {
  if (!hasLackingSongsFile(source.id)) return []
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
  if (!hasLackingSongsFile(sourceId)) return []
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
