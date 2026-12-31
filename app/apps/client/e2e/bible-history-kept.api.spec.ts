import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { answerOf } from './helpers/heavy-work/answer-of'
import { rawRequest } from './helpers/raw-request'
import { signedInUser } from './helpers/signed-in-user'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * T-481: the Bible history stays until someone who runs the screens clears it,
 * and a church's old verses come back in it with
 * scripts/restore-bible-history.ts, while its app runs (made-up rows, as many
 * as the church it was written for has, over the app's own Bibles).
 */

const SCRIPT = fileURLToPath(
  new URL('../../../scripts/restore-bible-history.ts', import.meta.url),
)
const ROWS = 3_400
const VERSES = 1_500
const DAY = 86_400
const FIRST = Date.UTC(2026, 0, 6, 8) / 1000

interface Row {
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
interface FoundRow extends Row {
  sources: string
  in_whole_copy: number
}
interface Shown {
  id: number
  verseId: number
  translationId: number
  bookId: number
  reference: string
  text: string
  createdAt: number
}

const COLUMNS =
  'verse_id, reference, text, translation_abbreviation, book_name, translation_id, book_id, chapter, verse, created_at'

let server: ExtraServer
let api: APIRequestContext
let folder: string

test.beforeAll(async () => {
  test.setTimeout(300_000)
  folder = makeTempDir('bible-history-restore')
  server = new ExtraServer()
  await server.start()
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.stop()
  if (folder) removeTempDir(folder)
})

test.beforeEach(async () => {
  await answerOk(api.delete('/api/bible-history'))
})

async function answerOk(answer: Promise<{ ok(): boolean }>) {
  expect((await answer).ok()).toBe(true)
}

const history = async () =>
  answerOf<Shown[]>(await api.get('/api/bible-history'))

/** Verses spread over every Bible the app has, as the history would hold them. */
function versesOfTheApp(count: number): Row[] {
  const db = new DatabaseSync(server.databasePath, { readOnly: true })
  try {
    return db
      .prepare(`
        SELECT v.id AS verse_id,
          b.book_name || ' ' || v.chapter || ':' || v.verse || ' - ' || t.abbreviation AS reference,
          v.text, t.abbreviation AS translation_abbreviation, b.book_name,
          v.translation_id, v.book_id, v.chapter, v.verse, 0 AS created_at
        FROM bible_verses v
        JOIN bible_books b ON b.id = v.book_id
        JOIN bible_translations t ON t.id = v.translation_id
        WHERE v.id % 41 = 0 LIMIT ?`)
      .all(count) as unknown as Row[]
  } finally {
    db.close()
  }
}

function makeFound(name: string, rows: FoundRow[]): string {
  const path = join(folder, name)
  const db = new DatabaseSync(path)
  db.exec(
    `CREATE TABLE found (${COLUMNS}, sources text, in_whole_copy integer)`,
  )
  const insert = db.prepare(
    `INSERT INTO found (${COLUMNS}, sources, in_whole_copy) VALUES (:verse_id, :reference, :text, :translation_abbreviation, :book_name, :translation_id, :book_id, :chapter, :verse, :created_at, :sources, :in_whole_copy)`,
  )
  db.exec('BEGIN')
  for (const row of rows) insert.run({ ...row })
  db.exec('COMMIT')
  db.close()
  return path
}

function restore(sources: string[], ...flags: string[]) {
  const output = execFileSync(
    'bun',
    [SCRIPT, '--into', server.databasePath, ...flags, ...sources],
    { cwd: folder, stdio: 'pipe', timeout: 120_000 },
  ).toString()
  return {
    output,
    number: (label: string) =>
      Number(new RegExp(`${label}: (\\d+)`).exec(output)?.[1]),
  }
}

const showVerse = async (row: Row) =>
  answerOk(
    api.post('/api/bible-history', {
      data: {
        verseId: row.verse_id,
        reference: row.reference,
        text: row.text,
        translationAbbreviation: row.translation_abbreviation,
        bookName: row.book_name,
        translationId: row.translation_id,
        bookId: row.book_id,
        chapter: row.chapter,
        verse: row.verse,
      },
    }),
  )

const keyOf = (row: { verseId: number; translationId: number }) =>
  `${row.verseId}/${row.translationId}`

test('the history outlives a close, an update and a crash; only Clear empties it, for good', async () => {
  for (const verse of versesOfTheApp(3)) await showVerse(verse)
  const shown = await history()
  expect(shown).toHaveLength(3)

  const reopen = async (end: () => Promise<void>) => {
    await api.dispose()
    await end()
    await server.start()
    api = await server.adminRequest()
  }
  await test.step('the app is closed', async () => {
    await reopen(() => server.stop())
    expect(await history()).toEqual(shown)
  })
  await test.step('an update closes it and opens it again', async () => {
    await reopen(() => server.stop('SIDECAR RESTART'))
    expect(await history()).toEqual(shown)
  })
  await test.step('the power goes', async () => {
    await reopen(() => server.crash())
    expect(await history()).toEqual(shown)
  })
  await test.step('who only follows the screens may not clear it, nor write in it', async () => {
    const viewer = await signedInUser(api, server.baseURL, ['bible.view'])
    const asViewer = async (method: string, body?: string) => {
      const headers = { Cookie: `user_auth=${viewer}` }
      const options = { method, headers, body }
      return (await rawRequest(server.baseURL, '/api/bible-history', options))
        .status
    }
    expect(await asViewer('GET')).toBe(200)
    expect(await asViewer('DELETE')).toBe(403)
    expect(await asViewer('POST', JSON.stringify(shown[0]))).toBe(403)
    expect(await history()).toEqual(shown)
  })
  await test.step('a verse shown after its Bible was installed again stays one, with its words of now', async () => {
    const [verse] = versesOfTheApp(1)
    const again = { ...verse, verse_id: 999_001, translation_id: 91 }
    await showVerse({ ...again, text: 'Cuvintele de acum' })
    const now = await history()
    expect(now).toHaveLength(shown.length)
    const known = now.filter(({ reference }) => reference === verse.reference)
    expect(known).toMatchObject([
      { id: shown[0].id, verseId: 999_001, text: 'Cuvintele de acum' },
    ])
  })
  await test.step('the user clears it', async () => {
    await answerOk(api.delete('/api/bible-history'))
    await reopen(() => server.stop())
    expect(await history()).toEqual([])
  })
})

test('old verses come back while the app runs: each once with its last date, nothing newer touched, nothing twice', async () => {
  const verses = versesOfTheApp(VERSES)
  expect(verses).toHaveLength(VERSES)
  expect(new Set(verses.map((row) => row.translation_id)).size).toBeGreaterThan(
    1,
  )

  // Each verse on several dates, the newest not last; a third under the ids
  // of a Bible installed at another time.
  const rows: FoundRow[] = Array.from({ length: ROWS }, (_, i) => {
    const row = verses[i % VERSES]
    const otherIds = i % 3 === 0
    return {
      ...row,
      verse_id: row.verse_id + (otherIds ? 100_000 : 0),
      book_id: row.book_id + (otherIds ? 500 : 0),
      translation_id: row.translation_id + (otherIds ? 7 : 0),
      created_at: FIRST + ((i * 7919) % ROWS) * 9_000,
      sources: 'C:\\backups\\cold\\app.db ; C:\\old\\app.db',
      in_whole_copy: i % 50 === 0 ? 0 : 1,
    }
  })
  const newestDate = new Map<string, number>()
  rows.forEach((row, i) => {
    const { verse_id: verseId, translation_id: translationId } =
      verses[i % VERSES]
    const key = keyOf({ verseId, translationId })
    newestDate.set(key, Math.max(newestDate.get(key) ?? 0, row.created_at))
  })

  // What must not come in, and one small correction, which must.
  const spare = versesOfTheApp(VERSES + 6).slice(VERSES)
  const corrected = { ...spare[0], text: `${spare[0].text.slice(0, -1)} ;` }
  const at = { created_at: FIRST + DAY, sources: 'app.db', in_whole_copy: 1 }
  const bad: FoundRow[] = [
    {
      ...spare[1],
      ...at,
      in_whole_copy: 0,
      text: spare[1].text.slice(0, -2),
    },
    { ...spare[2], ...at, text: 'Un cu totul alt verset decat acesta' },
    { ...spare[3], ...at, created_at: Math.floor(Date.now() / 1000) + DAY },
    { ...spare[3], ...at, created_at: FIRST - 30 * DAY },
    { ...spare[4], ...at, chapter: spare[4].chapter + 1 },
    {
      ...spare[5],
      ...at,
      translation_abbreviation: 'GONE',
      reference: spare[5].reference.replace(/- .*/, '- GONE'),
    },
  ]
  const found = makeFound('found.sqlite', [
    ...rows,
    { ...corrected, ...at },
    ...bad,
  ])
  const foundHash = () =>
    createHash('sha256').update(readFileSync(found)).digest('hex')
  const hashBefore = foundHash()

  // The church showed two verses lately: one is among the old ones too.
  await showVerse(verses[10])
  await showVerse({ ...spare[1] })
  const recent = await history()
  expect(recent).toHaveLength(2)

  const dry = restore([found])
  expect(dry.output).toContain('DRY RUN: nothing was written')
  expect(await history()).toEqual(recent)

  const real = restore([found], '--apply')
  const added = VERSES - 1 + 1 // all but the one shown lately, and the correction
  expect(dry.number('to add')).toBe(added)
  expect(real.number('added')).toBe(added)
  const after = await history()
  expect(after).toHaveLength(added + recent.length)
  expect(new Set(after.map(keyOf)).size).toBe(after.length)
  for (const row of recent) expect(after).toContainEqual(row)

  // Every verse has today's ids and the last date it was shown.
  const recentKeys = new Set(recent.map(keyOf))
  const dates = new Map(after.map((row) => [keyOf(row), row.createdAt / 1000]))
  for (const [key, date] of newestDate)
    if (!recentKeys.has(key)) expect(dates.get(key), key).toBe(date)
  const books = new Map(verses.map((row) => [row.verse_id, row.book_id]))
  for (const row of after)
    if (books.has(row.verseId)) expect(row.bookId).toBe(books.get(row.verseId))
  for (const row of bad.slice(1)) {
    expect(after.map(({ reference }) => reference)).not.toContain(row.reference)
    expect(real.output).toContain(`LEFT OUT ${row.reference}`)
  }
  expect(after.find((row) => row.verseId === spare[1].verse_id)?.text).toBe(
    spare[1].text,
  )
  expect(real.number('rows whose text differs a little')).toBe(1)
  expect(after.find((row) => row.verseId === spare[0].verse_id)?.text).toBe(
    spare[0].text,
  )

  const again = restore([found], '--apply')
  expect(again.number('added')).toBe(0)
  expect(again.number('given a newer date')).toBe(0)
  expect(await history()).toEqual(after)
  expect(foundHash()).toBe(hashBefore)
  expect(
    readdirSync(folder).filter((name) => /-(wal|shm)$/.test(name)),
  ).toEqual([])
})

test('an update that empties the history: the import and what was shown since come back from both sources', async () => {
  const [old, shownAgain, onlyNew] = versesOfTheApp(3)
  const found = makeFound('before-update.sqlite', [
    { ...old, created_at: FIRST, sources: 'app.db', in_whole_copy: 1 },
    {
      ...shownAgain,
      created_at: FIRST + DAY,
      sources: 'app.db',
      in_whole_copy: 1,
    },
  ])
  restore([found], '--apply')
  await showVerse(shownAgain)
  await showVerse(onlyNew)
  const before = await history()
  expect(before).toHaveLength(3)

  // The app is open: what it saved last is still in the journal.
  const copy = join(folder, 'live-copy.db')
  for (const end of ['', '-wal', '-shm'])
    copyFileSync(`${server.databasePath}${end}`, `${copy}${end}`)
  await answerOk(api.delete('/api/bible-history'))

  const withoutIds = (rows: Shown[]) =>
    rows.map((row) => ({ ...row, id: undefined }))
  // The old rows first, then the copy: a verse there with an older date gets
  // the date it was last shown.
  restore([found], '--apply')
  expect(restore([copy], '--apply').number('given a newer date')).toBe(1)
  expect(withoutIds(await history())).toEqual(withoutIds(before))

  await answerOk(api.delete('/api/bible-history'))
  restore([copy, found], '--apply')
  expect(withoutIds(await history())).toEqual(withoutIds(before))
  expect(restore([found, copy], '--apply').number('added')).toBe(0)
})
