import {
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import {
  addLinkSource,
  openSongXml,
  publishSongFolder,
  setAutoUpdate,
} from './helpers/song-folder-source'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * A backup is a consistent snapshot, whatever the song updates' worker (its
 * own connection to app.db) writes or checkpoints meanwhile: local backups
 * taken while it imports song sources, one after another, pass SQLite's integrity check,
 * need no WAL file, and restore cleanly. A backup of a damaged database
 * fails loudly, with the code the app explains, and keeps no file.
 */

test.describe.configure({ mode: 'serial', timeout: 600_000 })

const SLOW = { timeout: 300_000 }
/** Sources the worker imports one after the other, writing each in turn. */
const SOURCES = 8
const SONGS_PER_SOURCE = 400
/** Backups taken while it writes: at least two, while it runs, up to six. */
const MIN_BACKUPS = 2
const MAX_BACKUPS = 6

const s3 = new FakeS3()
const server = new ExtraServer()
const folder = makeTempDir('church-hub-backup-writing-')
let api: APIRequestContext

/** Fails with what the server answered and logged, not only its status. */
async function expectOk(response: APIResponse) {
  if (response.status() === 200) return
  expect(
    response.status(),
    `${response.url()} answered ${await response.text()}\nServer log:\n${server.log.slice(-4000)}`,
  ).toBe(200)
}

function readDatabase<T>(path: string, read: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    return read(db)
  } finally {
    db.close()
  }
}

/** What SQLite's full integrity check says of the file, and its song count. */
function inspect(path: string) {
  return readDatabase(path, (db) => ({
    integrity: (
      db.prepare('PRAGMA integrity_check').all() as {
        integrity_check: string
      }[]
    ).map((row) => row.integrity_check),
    songs: (
      db.prepare('SELECT COUNT(*) AS n FROM songs').get() as { n: number }
    ).n,
  }))
}

/** The file stands alone: rollback journal mode (header bytes 18-19 are 1, 2 is WAL), no -wal beside it. */
function expectNoWal(path: string) {
  const header = readFileSync(path).subarray(0, 20)
  expect(header.subarray(0, 15).toString()).toBe('SQLite format 3')
  expect([header[18], header[19]]).toEqual([1, 1])
  expect(existsSync(`${path}-wal`)).toBe(false)
}

/** A table of its own with an index whose root page is overwritten. */
function damageAnIndex(path: string, table: string) {
  const db = new DatabaseSync(path)
  db.exec(`CREATE TABLE ${table} (id INTEGER PRIMARY KEY, a TEXT)`)
  db.exec(`CREATE INDEX ${table}_a ON ${table} (a)`)
  const insert = db.prepare(`INSERT INTO ${table} (a) VALUES (?)`)
  db.exec('BEGIN')
  for (let i = 0; i < 5000; i++) insert.run(`row ${i} ${'z'.repeat(60)}`)
  db.exec('COMMIT')
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  const { rootpage } = db
    .prepare('SELECT rootpage FROM sqlite_master WHERE name = ?')
    .get(`${table}_a`) as { rootpage: number }
  const { page_size } = db.prepare('PRAGMA page_size').get() as {
    page_size: number
  }
  db.close()
  const file = readFileSync(path)
  file.fill(0xff, (rootpage - 1) * page_size + 100, rootpage * page_size)
  writeFileSync(path, file)
}

const SYLLABLES =
  'ba ce di fo gu ha je ki lo mu na pe ri so tu va ze bi co du'.split(' ')

/**
 * Lyrics of their own for each seed, made of words no other song shares:
 * a song like another waits for review instead of being imported.
 */
function lyrics(seed: number): string {
  let state = seed + 1
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return SYLLABLES[(state >> 8) % SYLLABLES.length]
  }
  return Array.from({ length: 60 }, () => next() + next() + next()).join(' ')
}

const songUpdatesRunning = async () =>
  (await (await api.get('/api/song-sources/updates')).json()).data
    .running as boolean

const localBackups = () =>
  readdirSync(folder).filter((name) => name.startsWith('church-hub-backup-'))

test.beforeAll(async () => {
  await s3.start()
  await server.start({
    // The song sources are checked only when a test asks (no network).
    CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
    CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
  })
  api = await server.adminRequest()
  // Every backup the test takes is kept: retention (5 by default) would
  // prune the first ones before they are checked.
  await expectOk(
    await api.put('/api/backup/config', {
      data: { localBackupPath: folder, maxBackups: MAX_BACKUPS },
    }),
  )
  // Imported, not only listed: the worker writes every song.
  await setAutoUpdate(api, true)
})

test.afterAll(async () => {
  await api?.dispose()
  await server.dispose()
  await s3.stop()
  removeTempDir(folder)
})

test('backups taken while the song worker writes are whole and restore cleanly', async ({}, testInfo) => {
  // Folders of their own per run: their songs are new each time.
  const run = `${testInfo.repeatEachIndex}-${Date.now()}`
  const sourceIds: string[] = []
  for (let source = 0; source < SOURCES; source++) {
    const sourceFolder = `/writing-${run}-${source}`
    const songs = Array.from({ length: SONGS_PER_SOURCE }, (_, i) => {
      const seed = source * SONGS_PER_SOURCE + i
      const title = `${lyrics(seed + 104_729).slice(0, 30)} ${run}`
      return {
        id: `s${i}`,
        title,
        xml: openSongXml(title, [lyrics(seed), lyrics(seed + 7919)]),
      }
    })
    const manifest = publishSongFolder(
      s3,
      sourceFolder,
      `E2E backup while writing ${sourceFolder}`,
      songs,
      sourceFolder,
    )
    sourceIds.push(await addLinkSource(api, manifest))
  }
  const songsBefore = inspect(server.databasePath).songs
  const backups: string[] = []

  await test.step('backups while the worker imports the songs', async () => {
    const started = await api.post('/api/song-sources/updates/run', {
      data: { sourceIds },
    })
    expect(started.status()).toBe(202)
    // Its first songs are in: it is writing, a source at a time.
    await expect
      .poll(() => inspect(server.databasePath).songs, { timeout: 120_000 })
      .toBeGreaterThan(songsBefore)
    while (backups.length < MAX_BACKUPS && (await songUpdatesRunning())) {
      const created = await api.post('/api/backup/local/now', SLOW)
      await expectOk(created)
      backups.push((await created.json()).data.path)
    }
    expect(
      backups.length,
      'backups taken while the worker still writes',
    ).toBeGreaterThanOrEqual(MIN_BACKUPS)
    await expect.poll(songUpdatesRunning, { timeout: 300_000 }).toBe(false)
  })

  const counts =
    await test.step('each backup is whole and stands alone', async () =>
      backups.map((path) => {
        expectNoWal(path)
        const { integrity, songs } = inspect(path)
        expect(integrity, path).toEqual(['ok'])
        return songs
      }))
  // Snapshots taken mid-import: none is torn, and later ones hold more songs.
  expect(counts[0]).toBeGreaterThan(songsBefore)
  expect(counts).toEqual([...counts].sort((a, b) => a - b))

  await test.step('the last one restores cleanly', async () => {
    const path = backups.at(-1) as string
    const restored = await api.post('/api/backup/local/restore', {
      data: { fileName: path.split(/[\\/]/).at(-1) },
      ...SLOW,
    })
    await expectOk(restored)
    expect((await restored.json()).data.success).toBe(true)
    expect(inspect(server.databasePath)).toEqual({
      integrity: ['ok'],
      songs: counts.at(-1),
    })
    const listed = await api.get('/api/songs?limit=1')
    await expectOk(listed)
  })

  // The next run starts from no backup, the restored database kept.
  for (const name of localBackups()) unlinkSync(join(folder, name))
})

test('a backup of a damaged database fails loudly and keeps no file', async () => {
  const damaged = 'e2e_damaged'
  await test.step('a page of one of its indexes is overwritten', async () => {
    await server.stop()
    damageAnIndex(server.databasePath, damaged)
    await server.start({
      CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
    })
    await api.dispose()
    api = await server.adminRequest()
  })

  await test.step('the backup fails with backup_check_failed, logged', async () => {
    const before = localBackups()
    const created = await api.post('/api/backup/local/now', SLOW)
    expect(created.status()).toBe(400)
    expect((await created.json()).error).toBe('backup_check_failed')
    expect(server.log).toContain("The database can't be backed up")
    expect(localBackups()).toEqual(before)
    // No temp copy is left beside the database either.
    expect(
      readdirSync(server.dataDir).filter((name) => name.startsWith('.backup-')),
    ).toEqual([])
  })
})
