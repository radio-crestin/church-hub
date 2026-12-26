import type { SourceSong } from '@church-hub/song-formats'

import { hasLackingSongsFile, openLackingSongsFile } from './lackingSongsFile'
import { sourceLyricsHash } from './sourceLyricsHash'
import type { Database } from 'bun:sqlite'
import {
  deletedSourceSongs,
  keepNotInLibrary,
  type SongVersionSuggestion,
} from '../../songs'
import type { SongSource } from '../types'

/** A song of a source the library lacks, as the last check classified it. */
export interface LackingSong extends SourceSong {
  /**
   * 'similar': the library has a version of it under another title, or had
   * the song itself and someone deleted it; only the user adds it.
   */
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
 * Keeps the songs of one part of a source a check found the library lacks,
 * so Song discovery shows them at once instead of downloading and comparing
 * the source again. They come a batch at a time (a whole site's at once took
 * 850 MB) and take the place of the part's last ones together, once all are
 * read.
 */
export async function saveLackingSongs(
  sourceId: string,
  part: { name: string },
  batches: AsyncIterable<LackingSong[]>,
): Promise<void> {
  const db = openLackingSongsFile(sourceId)
  try {
    db.run('CREATE TEMP TABLE found AS SELECT * FROM lacking_songs LIMIT 0')
    const insert = db.query(
      `INSERT INTO found
         (id, part, position, title, source_filename, hymn_number, book,
          theme, verdict, song)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    let position = 0
    const insertAll = db.transaction((songs: LackingSong[]) => {
      for (const song of songs) {
        const { title, metadata } = song.parsed
        insert.run(
          song.id,
          part.name,
          ++position,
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
      db.query('DELETE FROM lacking_songs WHERE part = ?').run(part.name)
      db.run('INSERT OR REPLACE INTO lacking_songs SELECT * FROM found')
    }).immediate()
  } finally {
    db.close()
  }
}

/** The part is checked, as it is at `hash`: all a check found in it is kept. */
export function markPartChecked(
  sourceId: string,
  { name, hash }: { name: string; hash: string },
): void {
  withFile(sourceId, (db) => {
    db.query(
      `INSERT INTO checked_parts (part, hash) VALUES (?, ?)
       ON CONFLICT (part) DO UPDATE SET hash = excluded.hash`,
    ).run(name, hash)
  })
}

/** The parts of a source already checked, each with its hash then. */
export function readCheckedParts(sourceId: string): Map<string, string> {
  if (!hasLackingSongsFile(sourceId)) return new Map()
  const parts = withFile(
    sourceId,
    (db) =>
      db.query('SELECT part, hash FROM checked_parts').all() as {
        part: string
        hash: string
      }[],
  )
  return new Map(parts.map(({ part, hash }) => [part, hash]))
}

/** Forgets the parts a source no longer has, with their lacking songs. */
export function dropOtherParts(
  sourceId: string,
  names: ReadonlySet<string>,
): void {
  const gone = [...readCheckedParts(sourceId).keys()].filter(
    (name) => !names.has(name),
  )
  if (gone.length === 0) return
  withFile(sourceId, (db) => {
    for (const table of ['lacking_songs', 'checked_parts']) {
      const drop = db.query(`DELETE FROM ${table} WHERE part = ?`)
      for (const name of gone) drop.run(name)
    }
  })
}

/** A source in parts has no order of its own: by book and number, then theme. */
const orderOf = (source: SongSource) =>
  source.format === 'song-shards'
    ? `book IS NULL, book, hymn_number IS NULL, CAST(hymn_number AS INTEGER),
       theme IS NULL, theme, title`
    : 'position'

/**
 * The songs the library still lacks, in the source's order: those added
 * since the check (by an import in Song discovery, say) are left out. With
 * `verdict`, only those with that one.
 */
export function listLackingSongs(
  source: SongSource,
  verdict: 'new' | null = null,
): LackingSongSummary[] {
  if (!hasLackingSongsFile(source.id)) return []
  const songs = withFile(
    source.id,
    (db) =>
      db
        .query(
          `SELECT id, title, source_filename AS sourceFilename,
                  hymn_number AS hymnNumber, book, theme, verdict
           FROM lacking_songs WHERE verdict = ?1 OR ?1 IS NULL
           ORDER BY ${orderOf(source)}`,
        )
        .all(verdict) as LackingSongSummary[],
  )
  const lacking = keepNotInLibrary(songs, {
    sourceId: source.id,
    nameIsEnough: !source.catalogue,
  })
  // One deleted since the check found it new is only offered, like one
  // deleted before it.
  const isNew = (song: LackingSongSummary) => song.verdict === 'new'
  const deleted = deletedSourceSongs(
    source.id,
    lacking.filter(isNew).map((song) => song.id),
  )
  const songsNow = lacking.map((song) =>
    deleted.has(song.id) ? { ...song, verdict: 'similar' as const } : song,
  )
  return verdict === 'new' ? songsNow.filter(isNew) : songsNow
}

/** A song the last check found similar to some of the library's. */
export type KnownSimilar = Pick<LackingSong, 'similar'> & {
  title: string
  fingerprint: string | null
}

/** The songs of one part found similar, by id, to not compare them again while unchanged. */
export function knownSimilarOfPart(
  sourceId: string,
  part: string,
): Map<string, KnownSimilar> {
  if (!hasLackingSongsFile(sourceId)) return new Map()
  const rows = withFile(
    sourceId,
    (db) =>
      db
        .query(
          `SELECT song FROM lacking_songs WHERE part = ? AND verdict = 'similar'`,
        )
        .all(part) as { song: string }[],
  )
  return new Map(
    rows.map((row) => {
      const song = JSON.parse(row.song) as LackingSong
      const { similar, parsed } = song
      const fingerprint = sourceLyricsHash(song)
      return [song.id, { similar, title: parsed.title, fingerprint }]
    }),
  )
}

/** The new songs one part of a source has waiting. */
export function newSongsOfPart(sourceId: string, part: string): string[] {
  return withFile(sourceId, (db) =>
    (
      db
        .query(
          `SELECT id FROM lacking_songs
           WHERE part = ? AND verdict = 'new' ORDER BY position`,
        )
        .all(part) as { id: string }[]
    ).map((row) => row.id),
  )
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
