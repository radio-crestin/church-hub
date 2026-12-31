#!/usr/bin/env bun
/**
 * Puts verses shown long ago back in Church Hub's Bible history, from an older
 * database or from rows collected out of several (T-481: up to v0.1.128 each
 * close of the app emptied it). One file with no imports of ours, so it can be
 * copied to a church's computer; what to run there: docs/bible-history.md.
 *
 *   bun restore-bible-history.ts --into <app.db> [--apply] <source>...
 *
 * <source>: a database with a `found` table (the columns of bible_history, and
 *   `in_whole_copy`: 0 for a row only read out of a file's erased space, which
 *   must then match the Bible exactly), else its own bible_history. It
 *   is copied to a temporary folder and read there, so nothing by it changes.
 *   Several are read as one, in any order.
 * --apply: write. Without it nothing is written, only counted.
 *
 * As the app does, it keeps one row for a verse and translation, with the last
 * time it was shown. So a second run finds nothing to do.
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

/** No history is older: a date before it, or in the future, is damage. */
const FIRST_DATE = Date.UTC(2026, 0, 1) / 1000
/** Less than this share of words in common is another verse, not a correction. */
const SAME_VERSE_SHARE = 0.5
const LOCK_WAIT_MS = 20_000
/** Left out because it is a repeat, not because something is wrong with it. */
const SHOWN_LATER = 'shown again later: one row a verse'
const ALREADY_THERE = 'the history has it, with this date or a newer one'

interface HistoryRow {
  verse_id: number
  reference: string
  text: string
  translation_abbreviation: string
  book_name: string
  translation_id: number
  book_id: number
  chapter: number
  verse: number
  created_at: number
}

type SavedRow = HistoryRow & { id: number }

interface SourceRow extends HistoryRow {
  in_whole_copy?: number
}

/** A verse as the target's Bible has it today. */
interface BibleVerse {
  verse_id: number
  book_id: number
  translation_id: number
  book_name: string
  text: string
}

type LeftOut = { why: string; row: SourceRow; bibleText?: string }

/** The source's verses as today's Bible has them, each with its last date. */
interface Matched {
  verses: HistoryRow[]
  leftOut: LeftOut[]
  textDiffers: { row: SourceRow; bibleText: string }[]
  otherIds: number
}

/** What the history lacks of them. */
interface Plan {
  add: HistoryRow[]
  /** Verses the history has with an older date. */
  redate: { id: number; from: number; to: number; reference: string }[]
  leftOut: LeftOut[]
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    into: { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
})

const COLUMNS =
  'verse_id, reference, text, translation_abbreviation, book_name, translation_id, book_id, chapter, verse, created_at'

/** Old Romanian texts have the cedilla letters, today's the comma ones. */
const comparable = (text: string) =>
  text
    .normalize('NFC')
    .replace(/ş/g, 'ș')
    .replace(/Ş/g, 'Ș')
    .replace(/ţ/g, 'ț')
    .replace(/Ţ/g, 'Ț')

/** The app's one row for a verse and translation, whatever ids it had then. */
const keyOf = (row: HistoryRow) =>
  JSON.stringify([
    row.translation_abbreviation,
    row.book_name,
    row.chapter,
    row.verse,
  ])

const wordsOf = (text: string) =>
  new Set(
    comparable(text)
      .toLowerCase()
      .match(/\p{L}+/gu) ?? [],
  )

function sharedWords(one: string, other: string): number {
  const [a, b] = [wordsOf(one), wordsOf(other)]
  const shared = [...a].filter((word) => b.has(word)).length
  return shared / Math.max(a.size, b.size, 1)
}

function hasTable(db: Database, name: string): boolean {
  return (
    db
      .query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(name) !== null
  )
}

function readSource(path: string): SourceRow[] {
  const folder = mkdtempSync(join(tmpdir(), 'bible-history-'))
  try {
    const copy = join(folder, 'source.db')
    copyFileSync(path, copy)
    // What the app saved last can still be in the journal beside it.
    if (existsSync(`${path}-wal`)) copyFileSync(`${path}-wal`, `${copy}-wal`)
    const db = new Database(copy)
    try {
      return hasTable(db, 'found')
        ? db
            .query<SourceRow, []>(`SELECT ${COLUMNS}, in_whole_copy FROM found`)
            .all()
        : db.query<SourceRow, []>(`SELECT ${COLUMNS} FROM bible_history`).all()
    } finally {
      db.close()
    }
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 })
  }
}

/** Why a row can't be trusted whatever the Bible says, or undefined. */
function damageIn(row: SourceRow, now: number): string | undefined {
  const texts = [
    row.reference,
    row.text,
    row.translation_abbreviation,
    row.book_name,
  ]
  if (!texts.every((text) => typeof text === 'string' && text !== ''))
    return 'a field is empty or damaged'
  if (![row.chapter, row.verse, row.created_at].every(Number.isInteger))
    return 'a number is damaged'
  if (row.created_at < FIRST_DATE || row.created_at > now)
    return 'its date is before 1 January 2026 or in the future'
  const place = `${row.book_name} ${row.chapter}:${row.verse}`
  const references = [place, `${place} - ${row.translation_abbreviation}`]
  if (!references.includes(row.reference))
    return 'its reference is not its book, chapter and verse'
  return undefined
}

function bibleReader(db: Database) {
  const query = db.query<BibleVerse, [string, number, number]>(`
    SELECT v.id AS verse_id, v.book_id, v.translation_id, b.book_name, v.text
    FROM bible_translations t
    JOIN bible_books b ON b.translation_id = t.id
    JOIN bible_verses v ON v.book_id = b.id AND v.chapter = ?2 AND v.verse = ?3
    WHERE t.abbreviation = ?1`)
  /**
   * The row's verse: by its book's name, else, for a book named otherwise
   * today, the one verse at that chapter and number with the very same text.
   */
  return (row: SourceRow): BibleVerse | undefined => {
    const verses = query.all(
      row.translation_abbreviation,
      row.chapter,
      row.verse,
    )
    const isSame = (one: string, other: string) =>
      comparable(one) === comparable(other)
    const byName = verses.filter((v) => isSame(v.book_name, row.book_name))
    if (byName.length === 1) return byName[0]
    const byText = verses.filter((v) => isSame(v.text, row.text))
    return byText.length === 1 ? byText[0] : undefined
  }
}

function matchVerses(db: Database, rows: SourceRow[]): Matched {
  const now = Math.floor(Date.now() / 1000)
  const findVerse = bibleReader(db)
  const matched: Matched = {
    verses: [],
    leftOut: [],
    textDiffers: [],
    otherIds: 0,
  }
  const newest = new Map<number, HistoryRow>()

  for (const row of rows) {
    const damage = damageIn(row, now)
    if (damage) {
      matched.leftOut.push({ why: damage, row })
      continue
    }
    const verse = findVerse(row)
    if (!verse) {
      matched.leftOut.push({ why: 'its verse is not in the Bible here', row })
      continue
    }
    const bibleText = verse.text
    if (comparable(bibleText) !== comparable(row.text)) {
      if (row.in_whole_copy === 0) {
        const why = 'read from erased space, and its text is not the verse'
        matched.leftOut.push({ why, row, bibleText })
        continue
      }
      if (sharedWords(bibleText, row.text) < SAME_VERSE_SHARE) {
        const why = 'its text is another verse'
        matched.leftOut.push({ why, row, bibleText })
        continue
      }
      matched.textDiffers.push({ row, bibleText })
    }
    if (
      row.verse_id !== verse.verse_id ||
      row.book_id !== verse.book_id ||
      row.translation_id !== verse.translation_id
    )
      matched.otherIds++

    const known = newest.get(verse.verse_id)
    if (known && known.created_at >= row.created_at) {
      matched.leftOut.push({ why: SHOWN_LATER, row })
      continue
    }
    if (known)
      matched.leftOut.push({
        why: SHOWN_LATER,
        row: known,
      })
    // The place and the words as the Bible has them today.
    const place = `${verse.book_name} ${row.chapter}:${row.verse}`
    newest.set(verse.verse_id, {
      reference: `${place} - ${row.translation_abbreviation}`,
      text: bibleText,
      translation_abbreviation: row.translation_abbreviation,
      chapter: row.chapter,
      verse: row.verse,
      created_at: row.created_at,
      verse_id: verse.verse_id,
      book_id: verse.book_id,
      translation_id: verse.translation_id,
      book_name: verse.book_name,
    })
  }

  matched.verses = [...newest.values()].sort(
    (a, b) => a.created_at - b.created_at,
  )
  return matched
}

function makePlan(history: SavedRow[], verses: HistoryRow[]): Plan {
  const plan: Plan = { add: [], redate: [], leftOut: [] }
  const inHistory = new Map<string, SavedRow>()
  for (const row of history) {
    const known = inHistory.get(keyOf(row))
    if (!known || known.created_at < row.created_at)
      inHistory.set(keyOf(row), row)
  }
  for (const row of verses) {
    const there = inHistory.get(keyOf(row))
    if (!there) plan.add.push(row)
    else if (there.created_at < row.created_at)
      plan.redate.push({
        id: there.id,
        from: there.created_at,
        to: row.created_at,
        reference: row.reference,
      })
    else
      plan.leftOut.push({
        why: ALREADY_THERE,
        row,
      })
  }
  return plan
}

const readHistory = (db: Database) =>
  db
    .query<SavedRow, []>(`SELECT id, ${COLUMNS} FROM bible_history ORDER BY id`)
    .all()

function write(db: Database, plan: Plan): void {
  const insert = db.query(
    `INSERT INTO bible_history (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  for (const row of plan.add)
    insert.run(
      row.verse_id,
      row.reference,
      row.text,
      row.translation_abbreviation,
      row.book_name,
      row.translation_id,
      row.book_id,
      row.chapter,
      row.verse,
      row.created_at,
    )
  const redate = db.query(
    'UPDATE bible_history SET created_at = ? WHERE id = ?',
  )
  for (const { id, to } of plan.redate) redate.run(to, id)
}

/** Throws, which undoes everything, unless the history is as it must be. */
function check(db: Database, before: SavedRow[], plan: Plan): SavedRow[] {
  const fail = (what: string): never => {
    throw new Error(`nothing was written: ${what}`)
  }
  const history = readHistory(db)
  const after = new Map(history.map((row) => [row.id, row]))
  if (after.size !== before.length + plan.add.length)
    fail(`${after.size} rows after ${before.length} + ${plan.add.length}`)
  const dates = new Map(plan.redate.map(({ id, to }) => [id, to]))
  for (const row of before) {
    const expected = { ...row, created_at: dates.get(row.id) ?? row.created_at }
    if (JSON.stringify(after.get(row.id)) !== JSON.stringify(expected))
      fail(`row ${row.id} (${row.reference}) changed`)
  }
  const { wrong } = db
    .query<{ wrong: number }, [number]>(`
      SELECT count(*) AS wrong FROM bible_history h
      LEFT JOIN bible_verses v ON v.id = h.verse_id
        AND v.translation_id = h.translation_id AND v.book_id = h.book_id
        AND v.chapter = h.chapter AND v.verse = h.verse
      WHERE v.id IS NULL AND h.id > ?`)
    .get(before.at(-1)?.id ?? 0) ?? { wrong: -1 }
  if (wrong !== 0) fail(`${wrong} added rows point to another verse`)
  const again = makePlan(history, plan.add)
  if (again.add.length + again.redate.length > 0)
    fail('a second run would add rows')
  return history
}

function countBy(items: { why: string }[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const { why } of items) counts.set(why, (counts.get(why) ?? 0) + 1)
  return [...counts]
}

const day = (seconds: number) =>
  Number.isFinite(seconds) && Math.abs(seconds) < 8e12
    ? new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')
    : String(seconds)

function print(line: string): void {
  // biome-ignore lint/suspicious/noConsole: the script's result
  console.log(line)
}

function main(): void {
  if (!options.into || positionals.length === 0)
    throw new Error(
      'usage: restore-bible-history.ts --into <app.db> [--apply] <source>...',
    )
  const target = resolve(options.into)
  const sources = positionals.map((path) => resolve(path))
  for (const path of [target, ...sources])
    if (!existsSync(path)) throw new Error(`no such file: ${path}`)
  if (sources.includes(target)) throw new Error('the source is the target')

  const read = sources.map((path) => ({ path, rows: readSource(path) }))
  const rows = read.flatMap((source) => source.rows)
  const db = new Database(
    target,
    options.apply ? { readwrite: true, create: false } : { readonly: true },
  )
  db.run(`PRAGMA busy_timeout = ${LOCK_WAIT_MS}`)

  let before: SavedRow[] = []
  let after: SavedRow[] = []
  let matched: Matched
  let plan: Plan
  let heldMs = 0
  try {
    // The long part, before the app has to wait for anything.
    matched = matchVerses(db, rows)
    if (options.apply) {
      // Takes the turn to write first, so no verse shown meanwhile is missed.
      const run = db.transaction(() => {
        const start = performance.now()
        before = readHistory(db)
        const made = makePlan(before, matched.verses)
        write(db, made)
        after = check(db, before, made)
        heldMs = performance.now() - start
        return made
      })
      plan = run.immediate()
    } else {
      before = readHistory(db)
      plan = makePlan(before, matched.verses)
    }
  } finally {
    db.close()
  }

  const report = resolve(
    `restore-bible-history-${options.apply ? 'done' : 'dry-run'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  )
  const added = after.slice(before.length)
  const leftOut = [...matched.leftOut, ...plan.leftOut]
  const { textDiffers, otherIds } = matched
  writeFileSync(
    report,
    JSON.stringify(
      { before, added, ...plan, leftOut, textDiffers, otherIds },
      null,
      2,
    ),
  )

  const problems = leftOut.filter(
    ({ why }) => why !== SHOWN_LATER && why !== ALREADY_THERE,
  )
  print(options.apply ? 'DONE' : 'DRY RUN: nothing was written')
  for (const source of read)
    print(`source ${basename(source.path)}: ${source.rows.length} rows`)
  print(`history before: ${before.length} verses`)
  print(`${options.apply ? 'added' : 'to add'}: ${plan.add.length} verses`)
  if (plan.add.length > 0)
    print(
      `  from ${day(plan.add[0].created_at)} to ${day(plan.add[plan.add.length - 1].created_at)} UTC`,
    )
  print(`given a newer date: ${plan.redate.length}`)
  print(`history after: ${before.length + plan.add.length} verses`)
  print(`left out: ${leftOut.length} rows`)
  for (const [why, count] of countBy(leftOut)) print(`  ${count}: ${why}`)
  print(`rows whose ids changed since: ${otherIds}`)
  print(`rows whose text differs a little: ${textDiffers.length}`)
  for (const { why, row } of problems)
    print(`LEFT OUT ${row.reference} (${day(row.created_at)}): ${why}`)
  if (options.apply)
    print(
      `checked before saving; the database was held ${heldMs.toFixed(0)} ms`,
    )
  print(`everything, row by row: ${report}`)
}

main()
