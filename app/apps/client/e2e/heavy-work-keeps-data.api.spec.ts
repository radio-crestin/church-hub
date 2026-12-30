import { expect, test } from '@playwright/test'

import { runOnServerCode } from './helpers/heavy-work/run-on-server-code'
import { writeProblemMix } from './helpers/problem-mix'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * T-400: what heavy jobs (docs/heavy-work.md) must never do to a church's
 * data, at moments too short for a request to hit: a restore, the app
 * closing, a job stopped between two of its writes.
 */

// Over runOnServerCode's own 90 s: the journal is looked at every 5 s, several
// times, and a busy computer took over 30 s for it.
test.describe.configure({ mode: 'parallel', timeout: 100_000 })

test('a job stopped because the app closes is not started again', async () => {
  // Longer than the wait before a crashed job's next try.
  const jobs = await runOnServerCode(`
    void heavy.runHeavyJob('database-checkpoint', null).catch(() => {})
    const [{ pid }] = heavy.listHeavyJobs()
    heavy.stopHeavyJobs()
    setTimeout(() => answer(heavy.listHeavyJobs().map((job) => ({ next: job.pid, first: isAlive(pid) }))), 1500)`)
  expect(jobs).toEqual([{ next: null, first: false }])
})

test('a restore waits for a helper that just ended its job', async () => {
  const stillThere = await runOnServerCode(`
    const job = heavy.runHeavyJob('database-checkpoint', null)
    const [{ pid }] = heavy.listHeavyJobs()
    await job
    await heavy.withHeavyJobsPaused(async () => answer(isAlive(pid)))`)
  expect(stillThere).toBe(false)
})

test('a delete under way never goes on in the library a restore puts back', async () => {
  const { result, before, after } = (await runOnServerCode(`
    const songs = () => db.query('SELECT count(*) AS n FROM songs').get().n
    const before = songs()
    const ids = db.query('SELECT id FROM songs').all().map((song) => song.id)
    const deleting = heavy.runHeavyJob('songs-delete', { ids }).then(() => 'done', (error) => error.message)
    await heavy.withHeavyJobsPaused(async () => {})
    answer({ result: await deleting, before, after: songs() })`)) as {
    result: string
    before: number
    after: number
  }
  expect(before).toBeGreaterThan(0)
  expect(after).toBe(before)
  expect(result).toBe('heavy_job_stopped')
})

test('a helper that died while it waited for a job is replaced', async () => {
  const result = await runOnServerCode(`
    const run = () => heavy.runHeavyJob('database-checkpoint', null, { keepMs: 60_000 })
    const first = run()
    const [{ pid }] = heavy.listHeavyJobs()
    await first
    process.kill(pid, 'SIGKILL')
    while (isAlive(pid)) await Bun.sleep(5)
    answer(await run().then(() => 'done', (error) => String(error)))`)
  expect(result).toBe('done')
})

/** Two Bibles of the same size, neither in the search index yet. */
const TWO_BIBLES = `
  const { saveTranslation } = await load('service/bible/import/saveTranslation.ts')
  const { rebuildSearchIndexes } = await load('service/search-index/rebuildSearchIndexes.ts')
  const { deleteBible } = await load('service/bible/delete/deleteBible.ts')
  const bible = (name, word) => saveTranslation(
    { name, abbreviation: name, language: 'ro' },
    { books: [{ bookCode: 'GEN', bookName: 'Geneza', bookOrder: 1, chapters: Array.from({ length: 20 }, (_, chapter) => ({
      chapter: chapter + 1,
      verses: Array.from({ length: 300 }, (_, verse) => ({ verse: verse + 1, text: word + ' ' + chapter + ' ' + verse })),
    })) }] })
  const first = bible('E2E1', 'zorlum')
  const second = bible('E2E2', 'zorpac')
  const found = (word) => db.query('SELECT count(*) AS n FROM bible_verses_fts WHERE bible_verses_fts MATCH ?').get(word).n
  /** Throws when the index and the verses don't agree. */
  const checkIndex = () => db.run("INSERT INTO bible_verses_fts (bible_verses_fts, rank) VALUES ('integrity-check', 1)")`

test('a Bible deleted before it was indexed leaves the others found', async () => {
  const words = await runOnServerCode(`${TWO_BIBLES}
    await rebuildSearchIndexes({ translationId: second.id })
    await deleteBible(first.id)
    // The others the app comes with, too.
    await rebuildSearchIndexes({ bible: true })
    checkIndex()
    const third = bible('E2E3', 'zorhar')
    await deleteBible(third.id)
    checkIndex()
    answer({ zorlum: found('zorlum'), zorpac: found('zorpac') })`)
  expect(words).toEqual({ zorlum: 0, zorpac: 6000 })
})

test('the Bible index rebuilt twice at once is whole', async () => {
  const words = await runOnServerCode(`${TWO_BIBLES}
    await Promise.all([
      rebuildSearchIndexes({ bible: true }),
      Bun.sleep(200).then(() => rebuildSearchIndexes({ bible: true })),
      rebuildSearchIndexes({ translationId: first.id }),
    ])
    checkIndex()
    answer({ zorlum: found('zorlum'), zorpac: found('zorpac') })`)
  expect(words).toEqual({ zorlum: 6000, zorpac: 6000 })
})

test('a Bible is deleted whole, once, or not at all', async () => {
  const seen = await runOnServerCode(`${TWO_BIBLES}
    await rebuildSearchIndexes({ bible: true })
    const verses = () => db.query('SELECT count(*) AS n FROM bible_verses WHERE translation_id = ?').get(first.id).n
    const parts = new Set()
    const watch = setInterval(() => parts.add(verses()), 1)
    const deleting = deleteBible(first.id)
    // Stopped once it deleted, before it says so: the next try finds it done.
    while (verses() > 0) await Bun.sleep(0)
    const [job] = heavy.listHeavyJobs()
    if (job?.pid) process.kill(job.pid, 'SIGKILL')
    const result = await deleting
    clearInterval(watch)
    answer({ success: result.success, parts: [...parts].filter((n) => n > 0 && n < 6000) })`)
  expect(seen).toEqual({ success: true, parts: [] })
})

test('songs replaced by as many others are found, though the app closed before it indexed them', async () => {
  const found = await runOnServerCode(`
    const { rebuildStaleSearchIndexes } = await load('db/rebuildStaleSearchIndexes.ts')
    db.run('DELETE FROM songs WHERE id NOT IN (SELECT id FROM songs LIMIT 200)')
    rebuildStaleSearchIndexes()
    const { join } = await import('node:path')
    const sourcePath = join(process.env.CHURCH_HUB_DATA_DIR, 'other.db')
    db.run('VACUUM INTO ?', [sourcePath])
    const { Database } = await import('bun:sqlite')
    const other = new Database(sourcePath)
    other.run("UPDATE songs SET title = 'Zorilor ' || id")
    const songs = other.query('SELECT count(*) AS n FROM songs').get().n
    other.close()
    await heavy.runHeavyJob('database-import', { sourcePath, options: { songs: true } })
    await initializeDatabase()
    rebuildStaleSearchIndexes()
    const { n } = getRawDatabase().query("SELECT count(*) AS n FROM songs_fts WHERE songs_fts MATCH 'zorilor'").get()
    answer({ songs, missed: songs - n })`)
  expect(found).toEqual({ songs: expect.any(Number), missed: 0 })
  expect((found as { songs: number }).songs).toBeGreaterThan(0)
})

test('a song deleted here while a sync is written stays deleted', async () => {
  const left = await runOnServerCode(`
    const { applyRemoteChanges } = await load('service/sync/applyRemoteChanges.ts')
    const { getLatestPendingSeq } = await load('service/sync/getLatestPendingSeq.ts')
    const { serializeLibrary } = await load('service/sync/serializeLibrary.ts')
    const since = getLatestPendingSeq()
    const library = await serializeLibrary('e2e', 'E2E', new Set())
    const [deleted, edited] = library.songs
    const op = (song) => ({ op: 'upsert', entityType: 'song', uuid: song.uuid, title: song.title, changeKind: 'updated', data: { ...song, title: 'Schimbată' } })
    db.run('DELETE FROM songs WHERE uuid = ?', [deleted.uuid])
    await applyRemoteChanges([op(deleted), op(edited)], { since, deleted: library.tombstones })
    const count = (sql, uuid) => db.query(sql).get(uuid).n
    answer({
      deleted: count('SELECT count(*) AS n FROM songs WHERE uuid = ?', deleted.uuid),
      goesOut: count('SELECT count(*) AS n FROM sync_tombstones WHERE entity_uuid = ?', deleted.uuid),
      edited: count("SELECT count(*) AS n FROM songs WHERE title = 'Schimbată' AND uuid = ?", edited.uuid),
    })`)
  expect(left).toEqual({ deleted: 0, goesOut: 1, edited: 1 })
})

test('an upload under way never puts back the address a signed-out device knows', async () => {
  const readUrl = await runOnServerCode(`
    const { getCloudIdentity, saveCloudIdentity, updateCloudIdentity } = await load('service/sync/cloud/cloudIdentityStore.ts')
    const { pushChanges } = await load('service/sync/cloud/pushChanges.ts')
    const service = Bun.serve({ port: 0, hostname: '127.0.0.1', async fetch() {
      // A device is signed out before this answer, made earlier, is read.
      await updateCloudIdentity({ readUrl: 'http://127.0.0.1/new' })
      return Response.json({ seq: 1, versions: [], readUrl: 'http://127.0.0.1/old' })
    } })
    await saveCloudIdentity({
      serviceUrl: 'http://127.0.0.1:' + service.port, churchId: 'e2e', deviceId: 'pc',
      readUrl: 'http://127.0.0.1/old', serverToken: 'e2e', ownerEmail: null,
    })
    await pushChanges(await getCloudIdentity(), [{ type: 'song', uuid: 'a', op: 'delete', baseVersion: 1 }])
    answer((await getCloudIdentity()).readUrl)`)
  expect(readUrl).toBe('http://127.0.0.1/new')
})

test('what the Mixer saves after a while waits for the heavy job that writes', async () => {
  const mix = makeTempDir('church-hub-mix-')
  try {
    writeProblemMix(mix, 'Mix')
    const recordings = await runOnServerCode(
      `
      const { takeWriteTurn } = await load('db/writeTurns.ts')
      const { listRecordings } = await load('service/mixing/recordings/listRecordings.ts')
      const { startImport } = await load('service/mixing/recordings/import/startImport.ts')
      const { importContext } = await load('service/mixing/recordings/import/importContext.ts')
      const { deleteRecording } = await load('service/mixing/recordings/deleteRecording.ts')
      const seen = []
      const whileAnotherWrites = async (work) => {
        const endTurn = await takeWriteTurn()
        const saving = work()
        await Bun.sleep(2000)
        seen.push({ meanwhile: listRecordings().length })
        endTurn()
        const saved = await saving
        seen.push({ after: listRecordings().length })
        return saved
      }
      const context = await importContext()
      const { id } = await whileAnotherWrites(() => startImport(process.env.E2E_MIX, {}, context))
      await whileAnotherWrites(() => deleteRecording(id))
      answer(seen)`,
      { E2E_MIX: mix },
    )
    expect(recordings).toEqual([
      { meanwhile: 0 },
      { after: 1 },
      { meanwhile: 1 },
      { after: 0 },
    ])
  } finally {
    removeTempDir(mix)
  }
})

test('a log file the disk is slow to write never holds the server', async () => {
  test.skip(process.platform === 'win32', 'no pipe there to write a file into')
  const written = await runOnServerCode(
    `
    const { execFileSync } = await import('node:child_process')
    const { logToFile } = await load('utils/fileLogger.ts')
    const { getLogsDir } = await load('utils/paths.ts')
    // A pipe read only after 3 s: a write into it waits, as on a busy disk.
    const file = getLogsDir() + '/server-' + new Date().toISOString().slice(0, 10) + '.log'
    execFileSync('mkfifo', [file])
    const reader = Bun.spawn(['sh', '-c', 'sleep 3; head -1 "$0"', file])
    let held = 0
    let last = performance.now()
    setInterval(() => {
      held = Math.max(held, performance.now() - last)
      last = performance.now()
    }, 10)
    logToFile('test', 'info', 'A line')
    const line = await new Response(reader.stdout).text()
    await Bun.sleep(50)
    answer({ line: line.includes('A line'), held: held > 1000 })`,
    // Its logs in its own folder, as in the desktop app.
    { TAURI_MODE: 'true' },
  )
  expect(written).toEqual({ line: true, held: false })
})

/** Two slides, and a second connection that writes for as long as a test says. */
const SLIDES = `
  const { Database } = await import('bun:sqlite')
  // First, as in the app: it and the slides import each other.
  await load('websocket/index.ts')
  const { getPresentationState, presentTemporaryAnnouncement, stopPresentation } = await load('service/presentation/presentation-state.ts')
  const { forgetInterruptedSlide, keepInterruptedSlide, readInterruptedState } = await load('service/interrupted-slide/interruptedRow.ts')
  const other = new Database(process.env.DATABASE_PATH)
  /** What the next start would find: the screens (1), and the slide kept beside them (2). */
  const stored = () => Object.fromEntries(
    other.query("SELECT id, json_extract(temporary_content, '$.data.content') AS slide FROM presentation_state").all().map(({ id, slide }) => [id, slide]))
  const until = async (isTrue) => { while (!isTrue()) await Bun.sleep(5) }
  /** Whether \`work\` went on at once: SQLite would wait 15 s for the other connection. */
  const atOnce = (work) => { const start = performance.now(); work(); return performance.now() - start < 2000 }
  presentTemporaryAnnouncement({ content: 'One' })
  await until(() => stored()[1] === 'One')`

test('the slide a crash left is kept, and let go, while a heavy job writes', async () => {
  const seen = await runOnServerCode(`${SLIDES}
    other.run('BEGIN IMMEDIATE')
    // As the server starts, with the screens already read from the database.
    getPresentationState()
    const kept = atOnce(() => { keepInterruptedSlide(); stopPresentation() })
    const interruptedAt = readInterruptedState()?.temporaryContent.data.content
    await Bun.sleep(300)
    const crashedThen = stored()
    other.run('COMMIT')
    await until(() => stored()[1] === null)
    const crashedLater = stored()

    other.run('BEGIN IMMEDIATE')
    const letGo = atOnce(() => { presentTemporaryAnnouncement({ content: 'Two' }); forgetInterruptedSlide() })
    const stillInterrupted = readInterruptedState()
    await Bun.sleep(300)
    other.run('COMMIT')
    await until(() => stored()[1] === 'Two')
    answer({ kept, interruptedAt, crashedThen, crashedLater, letGo, stillInterrupted, after: stored() })`)
  expect(seen).toEqual({
    kept: true,
    interruptedAt: 'One',
    // Never both, nor none: whenever it stops again, the slide is known.
    crashedThen: { 1: 'One' },
    crashedLater: { 1: null, 2: 'One' },
    letGo: true,
    stillInterrupted: null,
    after: { 1: 'Two' },
  })
})

test('a slide changed while another database takes its place is saved in it', async () => {
  const seen = await runOnServerCode(`${SLIDES}
    const { closeDatabase } = await load('db/index.ts')
    closeDatabase()
    presentTemporaryAnnouncement({ content: 'Two' })
    await Bun.sleep(300)
    const meanwhile = stored()
    await initializeDatabase()
    await until(() => stored()[1] === 'Two')
    answer({ meanwhile, after: stored() })`)
  expect(seen).toEqual({ meanwhile: { 1: 'One' }, after: { 1: 'Two' } })
})

/** A large write, and which journal is used: another one each time SQLite begins it. */
const JOURNAL = `
  const { readFileSync, statSync } = await import('node:fs')
  const journal = () => readFileSync(process.env.DATABASE_PATH + '-wal').subarray(16, 24).toString('hex')
  const journalMb = () => statSync(process.env.DATABASE_PATH + '-wal').size / 1024 / 1024
  const verses = Array.from({ length: 20_000 }, (_, i) => '<verse number="' + (i + 1) + '">' + 'Slava Domnului '.repeat(20) + '</verse>')
  const xmlContent = '<bible translation="E2E"><testament name="Old"><book number="1"><chapter number="1">' + verses.join('') + '</chapter></book></testament></bible>'
  const writeMuch = (name) => heavy.runHeavyJob('bible-import', { input: { name, abbreviation: name, language: 'ro', xmlContent } })`

test('the server never begins the journal again: who copies it does', async () => {
  const begunBy = await runOnServerCode(`${JOURNAL}
    const save = () => db.run('UPDATE songs SET title = title WHERE id = (SELECT min(id) FROM songs)')
    const jobs = {
      'a large write': () => writeMuch('E2E'),
      'the journal copied': () => heavy.runHeavyJob('database-checkpoint', null),
    }
    const begunBy = {}
    for (const [name, run] of Object.entries(jobs)) {
      save()
      const before = journal()
      await run()
      const after = journal()
      save()
      begunBy[name] = { job: after !== before, server: journal() !== after }
    }
    answer(begunBy)`)
  expect(begunBy).toEqual({
    // Copied by itself, it would hold the slides on a slow disk.
    'a large write': { job: false, server: false },
    'the journal copied': { job: true, server: false },
  })
})

test('the journal is copied into the database, but not during a service', async () => {
  const seen = await runOnServerCode(`${SLIDES}${JOURNAL}
    const { startCheckpoints } = await load('db/checkpoint/startCheckpoints.ts')
    const { serviceLately } = await load('service/heavy-work/serviceLately.ts')
    // The slide is hidden, as between two songs: the service still goes on.
    stopPresentation()
    let serviceOver = false
    let asked = 0
    startCheckpoints(() => { asked++; return !serviceOver && serviceLately() })
    const before = journal()
    await writeMuch('E2E')
    const askedThen = asked
    await until(() => asked >= askedThen + 2 && heavy.listHeavyJobs().length === 0)
    const inService = { copied: journal() !== before, large: journalMb() > 4 }
    serviceOver = true
    // It begins again before SQLite cuts it: whoever copies it is done once it is cut.
    await until(() => journal() !== before && heavy.listHeavyJobs().length === 0)
    answer({ inService, small: journalMb() < 4 })`)
  expect(seen).toEqual({
    inService: { copied: false, large: true },
    small: true,
  })
})
