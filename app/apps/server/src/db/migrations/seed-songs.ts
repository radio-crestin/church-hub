import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import { writeSongsSearchIndex } from '../../service/songs/search'
import { withTriggersSuppressed } from '../../service/sync/syncStateStore'
import { inSlices } from '../../utils/requestPriority'
import defaultSongsFile from '../fixtures/default-songs.json' with {
  type: 'file',
}
import { readFixtureFile } from '../fixtures/readFixtureFile'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed-songs:${level}] ${message}`)
}

interface SongSlideFixture {
  content: string
  label: string | null
  sortOrder: number
}

export interface SongFixture {
  title: string
  categoryName: string | null
  sourceFilename: string | null
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  timeSignature: string | null
  theme: string | null
  altTheme: string | null
  hymnNumber: string | null
  keyLine: string | null
  presentationOrder: string | null
  presentationCount: number
  lastPresentedAt: number | null
  lastManualEdit: number | null
  slides: SongSlideFixture[]
}

/** The default songs, as one seedOnce item. */
const DEFAULT_SONGS = 'songs:default_library'

/**
 * A new sync identity, 32 hex digits as add-sync.ts gives every row, its
 * first 12 the time in ms it is made (`?`, as a UUIDv7 starts): songs seeded
 * one after another go in at the end of the uuid index, so a slice of them
 * writes a few of its pages, not hundreds (each one journaled on a
 * browser's OPFS database: a guest's library filled in 22% faster).
 */
const TIME_ORDERED_UUID = "printf('%012x', ?) || lower(hex(randomblob(10)))"

/**
 * The prepared statements a songs seed runs, for one database. `withUuid`:
 * each song gets its sync identity as it goes in, for a seed past add_sync
 * whose change tracking is quiet (seedSongsInSlices); the migrations' seed
 * runs before add_sync, which gives the seeded songs theirs.
 */
function songInserts(db: Database, { withUuid = false } = {}) {
  const categories = db
    .query('SELECT id, name FROM song_categories')
    .all() as Array<{ id: number; name: string }>
  const categoryMap = new Map(categories.map((c) => [c.name, c.id]))

  // Prepared statements in a transaction collapse ~26k implicit commits into
  // one. On Windows (NTFS + Defender + bun:sqlite fsync) the row-at-a-time
  // version takes >120s and blew our CI smoke test; batched it drops to ~1s.
  const insertSong = db.prepare(
    `INSERT INTO songs
      (title, category_id, source_filename, author, copyright, ccli, tempo,
       time_signature, theme, alt_theme, hymn_number, key_line, presentation_order,
       presentation_count, last_presented_at, last_manual_edit${withUuid ? ', uuid' : ''},
       created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${withUuid ? `, ${TIME_ORDERED_UUID}` : ''},
       unixepoch(), unixepoch())`,
  )
  const insertSlide = db.prepare(
    `INSERT INTO song_slides
      (song_id, content, label, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, unixepoch(), unixepoch())`,
  )
  // Identity is the title *and* the words, not the title alone. A hymnal
  // genuinely holds different songs under one name — the fixture carries a
  // dozen of them — and keying only on the title dropped every one of those
  // after the first, silently, on every fresh install. The first slide is
  // enough to tell them apart and keeps re-runs idempotent.
  const findSongsByTitle = db.prepare<{ id: number }, [string]>(
    'SELECT id FROM songs WHERE title = ?',
  )
  const firstSlideOf = db.prepare<{ content: string }, [number]>(
    'SELECT content FROM song_slides WHERE song_id = ? ORDER BY sort_order LIMIT 1',
  )
  const alreadySeeded = (song: SongFixture): boolean => {
    const opening = song.slides?.[0]?.content ?? ''
    for (const row of findSongsByTitle.all(song.title)) {
      if ((firstSlideOf.get(row.id)?.content ?? '') === opening) return true
    }
    return false
  }

  /** Inserts the song and its slides: its id, or null when it is in already. */
  return function insert(song: SongFixture): number | null {
    if (alreadySeeded(song)) {
      log('debug', `Song already exists: ${song.title}, skipping`)
      return null
    }
    const categoryId = song.categoryName
      ? (categoryMap.get(song.categoryName) ?? null)
      : null

    // Fresh-install hygiene: the shipped fixture carries `keyLine`
    // (tonality) and `presentationCount`/`lastPresentedAt` from the
    // maintainer's own DB at fixture-dump time. A new church starting from
    // scratch should see zero plays + no preset tonality on these songs —
    // they pick their own key and the usage counters reflect THEIR usage.
    // Existing installs aren't touched: only songs not in the table yet go in.
    const result = insertSong.run(
      song.title,
      categoryId,
      song.sourceFilename,
      song.author,
      song.copyright,
      song.ccli,
      song.tempo,
      song.timeSignature,
      song.theme,
      song.altTheme,
      song.hymnNumber,
      null, // keyLine — fresh installs start blank
      song.presentationOrder,
      0, // presentationCount — fresh installs start at zero
      null, // lastPresentedAt — fresh installs have no history
      song.lastManualEdit,
      ...(withUuid ? [Date.now()] : []),
    )

    const songId = Number(result.lastInsertRowid)
    if (!songId) {
      throw new Error(
        `[seed-songs] Failed to insert song '${song.title}'. The songs table may be missing required columns (e.g., last_presented_at). Ensure the addLastPresentedAt migration runs before seedSongs.`,
      )
    }

    for (const slide of song.slides) {
      insertSlide.run(songId, slide.content, slide.label, slide.sortOrder)
    }
    return songId
  }
}

/**
 * Seeds default songs from fixture file, into a database without songs,
 * once (seedOnce): a church that removed every song doesn't get them back.
 *
 * To update fixtures:
 * 1. Add/edit songs in the UI
 * 2. Run: bun run fixtures
 * @throws Error if seeding fails
 */
export function seedSongs(db: Database): void {
  try {
    // Check if songs already exist in database
    const existingCount = db
      .query<{ count: number }, []>('SELECT COUNT(*) as count FROM songs')
      .get()?.count
    if (existingCount && existingCount > 0) {
      log('info', `Songs already seeded (${existingCount} songs), skipping`)
      return
    }

    const songs = readFixtureFile<SongFixture[]>(defaultSongsFile)

    if (!Array.isArray(songs) || songs.length === 0) {
      log('info', 'No songs fixtures available, skipping seed')
      return
    }

    log('info', `Seeding ${songs.length} song(s) from fixtures...`)

    const insert = songInserts(db)
    let seededCount = 0
    const seedAll = db.transaction(() => {
      for (const song of songs) {
        if (insert(song) !== null) seededCount++
      }
    })
    seedOnce(db, DEFAULT_SONGS, seedAll)

    log('info', `Seeded ${seededCount} song(s) from fixtures`)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error during seeding'
    throw new Error(
      `[seed-songs] Failed to seed songs: ${message}. Ensure the 'songs' and 'song_slides' tables exist with correct schema.`,
    )
  }
}

/**
 * More default songs, behind pages the app already answers (a browser's
 * guest or demo database, whose library streams in after it opened): a few
 * hundred songs per transaction, each indexed for search as it goes in,
 * yielding to requests between them. A seed, not a local edit: the change
 * tracking stays quiet, as for the migrations' seed, and each song gets its
 * sync identity as it goes in. A song already in is left as it is.
 */
export async function seedSongsInSlices(
  db: Database,
  songs: SongFixture[],
): Promise<void> {
  const insert = songInserts(db, { withUuid: true })
  await inSlices(
    songs,
    (song) => {
      const songId = insert(song)
      if (songId !== null) writeSongsSearchIndex([songId])
    },
    (run) => db.transaction(() => withTriggersSuppressed(run))(),
  )
}
