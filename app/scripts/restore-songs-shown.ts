#!/usr/bin/env bun
/**
 * Puts songs shown long ago in Church Hub's history of songs shown, from rows
 * collected out of older databases (T-482: up to v0.1.129 the app kept only
 * when each song was shown last). One file with no imports of ours, so it can
 * be copied to a church's computer; what to run there: docs/songs-shown.md.
 *
 *   bun restore-songs-shown.ts --into <app.db> [--apply] <source>...
 *
 * <source>: a database with a `shown` table (song_uuid, title, time in epoch
 *   seconds, kind), else an older app.db, whose songs' last showings it takes.
 *   It is copied to a temporary folder and read there, so nothing by it
 *   changes. Several are read as one, in any order.
 * --apply: write. Without it nothing is written, only counted.
 *
 * Each showing goes in once, so a second run finds nothing to do, and what the
 * history already holds never changes.
 */

import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { Database } from 'bun:sqlite'

/** The app counts no showing before it: an older date, or one to come, is damage. */
const FIRST_DATE = Date.UTC(2026, 0, 1) / 1000
const LOCK_WAIT_MS = 20_000
/** Left out because it is a repeat, not because something is wrong with it. */
const REPEATED = 'the same showing, in another old database too'
const ALREADY_THERE = 'the history has it'

interface SourceRow {
  /** Empty in a database from before songs had one. */
  song_uuid: string | null
  title: string
  time: number
  kind: string
}

interface Showing {
  song_uuid: string
  title: string
  shown_at: number
}

type SavedShowing = Showing & { id: number }
type LeftOut = { why: string; row: SourceRow }

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    into: { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
})

/** Old Romanian titles have the cedilla letters, today's the comma ones. */
const comparable = (title: string) =>
  title
    .normalize('NFC')
    .replace(/ş/g, 'ș')
    .replace(/Ş/g, 'Ș')
    .replace(/ţ/g, 'ț')
    .replace(/Ţ/g, 'Ț')
    .trim()

const keyOf = ({ song_uuid, shown_at }: Showing) => `${shown_at}/${song_uuid}`

function hasTable(db: Database, name: string): boolean {
  return (
    db
      .query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(name) !== null
  )
}

function hasColumn(db: Database, table: string, column: string): boolean {
  return (
    db
      .query('SELECT 1 FROM pragma_table_info(?) WHERE name = ?')
      .get(table, column) !== null
  )
}

function readSource(path: string): SourceRow[] {
  const folder = mkdtempSync(join(tmpdir(), 'songs-shown-'))
  try {
    const copy = join(folder, 'source.db')
    copyFileSync(path, copy)
    // What the app saved last can still be in the journal beside it.
    if (existsSync(`${path}-wal`)) copyFileSync(`${path}-wal`, `${copy}-wal`)
    const db = new Database(copy)
    try {
      if (hasTable(db, 'shown')) {
        return db
          .query<SourceRow, []>(
            'SELECT song_uuid, title, time, kind FROM shown',
          )
          .all()
      }
      const uuid = hasColumn(db, 'songs', 'uuid') ? 'uuid' : 'NULL'
      return db
        .query<SourceRow, []>(
          `SELECT ${uuid} AS song_uuid, title, last_presented_at AS time,
             'shown' AS kind
           FROM songs WHERE last_presented_at IS NOT NULL`,
        )
        .all()
    } finally {
      db.close()
    }
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 })
  }
}

/** Why a row can't be trusted whatever the library says, or undefined. */
function damageIn({ title, time, kind }: SourceRow, now: number) {
  if (kind !== 'shown') return `it says "${kind}", not that it was shown`
  if (typeof title !== 'string' || title.trim() === '') return 'it has no title'
  if (!Number.isInteger(time)) return 'its time is damaged'
  if (time < FIRST_DATE || time > now)
    return 'its date is before 1 January 2026 or in the future'
}

/** The uuid of each title only one song of the library has. */
function uuidsByTitle(db: Database): Map<string, string | null> {
  const uuids = new Map<string, string | null>()
  const songs = db
    .query<{ uuid: string; title: string }, []>('SELECT uuid, title FROM songs')
    .all()
  for (const { uuid, title } of songs) {
    const key = comparable(title)
    uuids.set(key, uuids.has(key) ? null : uuid)
  }
  return uuids
}

/** The sources' showings, each once and by its song's uuid. */
function matchSongs(db: Database, rows: SourceRow[]) {
  const now = Math.floor(Date.now() / 1000)
  const byTitle = uuidsByTitle(db)
  const showings = new Map<string, Showing>()
  /** Time and title of each, to know a row with no uuid as the same showing. */
  const named = new Set<string>()
  const leftOut: LeftOut[] = []
  let foundByTitle = 0

  const add = (row: SourceRow, song_uuid: string) => {
    const showing = { song_uuid, title: row.title, shown_at: row.time }
    if (showings.has(keyOf(showing))) {
      leftOut.push({ why: REPEATED, row })
      return false
    }
    showings.set(keyOf(showing), showing)
    named.add(`${row.time}/${comparable(row.title)}`)
    return true
  }

  const sound = rows.filter((row) => {
    const why = damageIn(row, now)
    if (why) leftOut.push({ why, row })
    return !why
  })
  for (const row of sound) if (row.song_uuid) add(row, row.song_uuid)
  for (const row of sound.filter(({ song_uuid }) => !song_uuid)) {
    const title = comparable(row.title)
    const uuid = byTitle.get(title)
    if (named.has(`${row.time}/${title}`)) leftOut.push({ why: REPEATED, row })
    else if (uuid) foundByTitle += add(row, uuid) ? 1 : 0
    else
      leftOut.push({
        why:
          uuid === null
            ? 'more than one song has this title today'
            : 'no song has this title today',
        row,
      })
  }
  return { showings: [...showings.values()], leftOut, foundByTitle }
}

const readHistory = (db: Database) =>
  db
    .query<SavedShowing, []>(
      'SELECT id, song_uuid, title, shown_at FROM songs_shown ORDER BY id',
    )
    .all()

/** What the history lacks of them, oldest first. */
function missingFrom(history: SavedShowing[], showings: Showing[]): Showing[] {
  const there = new Set(history.map(keyOf))
  return showings
    .filter((showing) => !there.has(keyOf(showing)))
    .sort((a, b) => a.shown_at - b.shown_at)
}

/** Throws, which undoes everything, unless the history is as it must be. */
function check(db: Database, before: SavedShowing[], added: Showing[]): void {
  const fail = (what: string): never => {
    throw new Error(`nothing was written: ${what}`)
  }
  const history = readHistory(db)
  const after = new Map(history.map((row) => [row.id, row]))
  if (after.size !== before.length + added.length)
    fail(`${after.size} rows after ${before.length} + ${added.length}`)
  for (const row of before) {
    if (JSON.stringify(after.get(row.id)) !== JSON.stringify(row))
      fail(`row ${row.id} (${row.title}) changed`)
  }
  if (missingFrom(history, added).length > 0)
    fail('a second run would add rows')
}

const day = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')

function print(line: string): void {
  // biome-ignore lint/suspicious/noConsole: the script's result
  console.log(line)
}

function main(): void {
  if (!options.into || positionals.length === 0)
    throw new Error(
      'usage: restore-songs-shown.ts --into <app.db> [--apply] <source>...',
    )
  const target = resolve(options.into)
  const sources = positionals.map((path) => resolve(path))
  for (const path of [target, ...sources])
    if (!existsSync(path)) throw new Error(`no such file: ${path}`)
  if (sources.includes(target)) throw new Error('the source is the target')

  const read = sources.map((path) => ({ path, rows: readSource(path) }))
  const db = new Database(
    target,
    options.apply ? { readwrite: true, create: false } : { readonly: true },
  )
  db.run(`PRAGMA busy_timeout = ${LOCK_WAIT_MS}`)

  let before: SavedShowing[] = []
  let added: Showing[] = []
  let matched: ReturnType<typeof matchSongs>
  try {
    if (!hasTable(db, 'songs_shown'))
      throw new Error(
        'this Church Hub has no history of songs shown yet: update it and start it once first',
      )
    // The long part, before the app has to wait for anything.
    matched = matchSongs(
      db,
      read.flatMap(({ rows }) => rows),
    )
    if (options.apply) {
      const insert = db.prepare(
        'INSERT INTO songs_shown (song_uuid, title, shown_at) VALUES (?, ?, ?)',
      )
      // Takes the turn to write first, so no song shown meanwhile is missed.
      db.transaction(() => {
        before = readHistory(db)
        added = missingFrom(before, matched.showings)
        for (const { song_uuid, title, shown_at } of added)
          insert.run(song_uuid, title, shown_at)
        check(db, before, added)
      }).immediate()
    } else {
      before = readHistory(db)
      added = missingFrom(before, matched.showings)
    }
  } finally {
    db.close()
  }

  const report = resolve(
    `restore-songs-shown-${options.apply ? 'done' : 'dry-run'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  )
  const { showings, leftOut, foundByTitle } = matched
  writeFileSync(report, JSON.stringify({ before, added, leftOut }, null, 2))

  print(options.apply ? 'DONE' : 'DRY RUN: nothing was written')
  for (const { path, rows } of read)
    print(`source ${basename(path)}: ${rows.length} rows`)
  print(`history before: ${before.length} songs shown`)
  print(`${options.apply ? 'added' : 'to add'}: ${added.length}`)
  if (added.length > 0)
    print(
      `  from ${day(added[0].shown_at)} to ${day(added[added.length - 1].shown_at)} UTC`,
    )
  print(`history after: ${before.length + added.length} songs shown`)
  print(`found by title, with no uuid: ${foundByTitle}`)
  print(`${ALREADY_THERE}: ${showings.length - added.length}`)
  print(`left out: ${leftOut.length} rows`)
  print(
    `  ${leftOut.filter(({ why }) => why === REPEATED).length}: ${REPEATED}`,
  )
  for (const { why, row } of leftOut)
    if (why !== REPEATED)
      print(
        `LEFT OUT "${row.title}" (${Number.isInteger(row.time) ? day(row.time) : row.time}): ${why}`,
      )
  print(`everything, row by row: ${report}`)
}

main()
