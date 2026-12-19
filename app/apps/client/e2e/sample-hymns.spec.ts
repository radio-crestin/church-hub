import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { startFakeAudioServer } from './helpers/fake-audio'
import { SERVER_PORT } from '../playwright.config'

/**
 * The music library starts with openly licensed sample hymns bundled with
 * the app (T-113, T-320), and they play wherever the app runs:
 * - a fresh install lists them;
 * - when the app's own folder moves (a Linux AppImage mounts at a new path
 *   on every launch, macOS may run a moved app from elsewhere, an update
 *   used to keep them in `sample-music`), the library follows it, keeping
 *   the hymns' ids, instead of listing files that are gone and play nothing;
 * - a hymn plays on the computer's audio server and seeks;
 * - a track whose file is gone says so instead of seeming to play.
 */

// Sorted, as the library lists them by title.
const HYMNS = [
  'Amazing Grace',
  'Ein feste Burg ist unser Gott',
  'Joy to the World',
  'Lobe den Herren',
  'Nearer, My God, to Thee',
  'Silent Night',
]

// Off the worker's port block, like the extra server's own port (+600).
const AUDIO_PORT = SERVER_PORT + 610
const AUDIO_ENV = { CHURCH_HUB_AUDIO_SERVER_PORT: String(AUDIO_PORT) }

interface MusicFile {
  id: number
  title: string | null
  filename: string
  path: string
  duration: number | null
}

interface MusicFolder {
  id: number
  name: string
  path: string
  fileCount: number
}

interface AudioState {
  is_playing: boolean
  current_time: number
  current_file: string | null
}

async function musicFiles(api: APIRequestContext): Promise<MusicFile[]> {
  const res = await api.get('/api/music/files')
  expect(res.ok()).toBe(true)
  return (await res.json()).data as MusicFile[]
}

async function musicFolders(api: APIRequestContext): Promise<MusicFolder[]> {
  const res = await api.get('/api/music/folders')
  expect(res.ok()).toBe(true)
  return (await res.json()).data as MusicFolder[]
}

async function libraryTitles(api: APIRequestContext): Promise<string[]> {
  return (await musicFiles(api))
    .map((file) => file.title ?? file.filename)
    .sort()
}

/** The library's hymns, all of them files that are there. */
async function playableHymns(api: APIRequestContext): Promise<string[]> {
  return (await musicFiles(api))
    .filter((file) => existsSync(file.path))
    .map((file) => file.title ?? file.filename)
    .sort()
}

/** A second of silence, as a WAV with no tags: listed by its file name. */
function silentWav(): Buffer {
  const rate = 8000
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + rate, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // mono
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate, 28)
  header.writeUInt16LE(1, 32)
  header.writeUInt16LE(8, 34)
  header.write('data', 36)
  header.writeUInt32LE(rate, 40)
  return Buffer.concat([header, Buffer.alloc(rate, 0x80)])
}

async function audioState(page: Page): Promise<AudioState> {
  const res = await page.request.get(`http://127.0.0.1:${AUDIO_PORT}/state`)
  return (await res.json()) as AudioState
}

test.describe('Sample hymns', () => {
  test.describe.configure({ mode: 'serial', timeout: 600_000 })

  let server: ExtraServer
  let stopAudio: (() => void) | undefined

  test.beforeAll(async () => {
    server = new ExtraServer()
    await server.start(AUDIO_ENV)
  })

  test.afterAll(async () => {
    stopAudio?.()
    await server?.dispose()
  })

  /** Quits the app, changes its database as `edit` says, starts it again. */
  async function restartWith(edit: (db: DatabaseSync) => void) {
    await server.stop()
    const db = new DatabaseSync(server.databasePath)
    try {
      edit(db)
    } finally {
      db.close()
    }
    await server.start(AUDIO_ENV)
  }

  /** Points the sample folder and its files at `dir`, as an older run left it. */
  function leaveSampleFolderIn(db: DatabaseSync, dir: string) {
    const folder = db.prepare('SELECT id FROM music_folders').get() as {
      id: number
    }
    db.prepare('UPDATE music_folders SET path = ? WHERE id = ?').run(
      dir,
      folder.id,
    )
    const files = db
      .prepare('SELECT id, path FROM music_files WHERE folder_id = ?')
      .all(folder.id) as { id: number; path: string }[]
    for (const file of files) {
      db.prepare('UPDATE music_files SET path = ? WHERE id = ?').run(
        join(dir, basename(file.path)),
        file.id,
      )
    }
  }

  test('a fresh install lists the sample hymns, and the library follows the app when its folder moves', async () => {
    let bundledDir = ''
    let idsBefore: number[] = []

    await test.step('a fresh install has the sample hymns in its music library', async () => {
      const api = await server.adminRequest()
      // The tags are read just after start.
      await expect.poll(() => playableHymns(api)).toEqual(HYMNS)
      const folders = await musicFolders(api)
      expect(
        folders.map(({ name, fileCount }) => ({ name, fileCount })),
      ).toEqual([{ name: 'Sample Hymns', fileCount: HYMNS.length }])
      bundledDir = folders[0]!.path
      expect(basename(bundledDir)).toBe('sample-hymns')

      const files = await musicFiles(api)
      for (const file of files) expect(file.duration).toBeGreaterThan(50)
      idsBefore = files.map((file) => file.id).sort()
    })

    await test.step('launched again from another path (a new AppImage mount), the library follows it and keeps its hymns', async () => {
      const oldMount = join(
        server.dataDir,
        'tmp-mount_ChurchA1b2C3',
        'sample-hymns',
      )
      await restartWith((db) => leaveSampleFolderIn(db, oldMount))
      const api = await server.adminRequest()

      await expect.poll(() => playableHymns(api)).toEqual(HYMNS)
      expect((await musicFolders(api)).map((f) => f.path)).toEqual([bundledDir])
      expect((await musicFiles(api)).map((file) => file.id).sort()).toEqual(
        idsBefore,
      )
    })

    await test.step('an install that kept them in the old sample-music folder, with the old sample clip, gets the hymns', async () => {
      const legacy = join(server.dataDir, 'resources', 'sample-music')
      await restartWith((db) => {
        leaveSampleFolderIn(db, legacy)
        const folder = db.prepare('SELECT id FROM music_folders').get() as {
          id: number
        }
        db.prepare(
          `INSERT INTO music_files (folder_id, path, filename, title, format)
           VALUES (?, ?, 'sample.mp3', 'Sample Audio', 'mp3')`,
        ).run(folder.id, join(legacy, 'sample.mp3'))
      })
      const api = await server.adminRequest()

      await expect.poll(() => libraryTitles(api)).toEqual(HYMNS)
      await expect.poll(() => playableHymns(api)).toEqual(HYMNS)
      expect((await musicFolders(api)).map((f) => f.path)).toEqual([bundledDir])
    })
  })

  async function openMusic(browser: Browser): Promise<Page> {
    const api = await server.adminRequest()
    const context = await browser.newContext({
      baseURL: server.baseURL,
      storageState: await api.storageState(),
      viewport: { width: 1440, height: 900 },
    })
    await api.dispose()
    const page = await context.newPage()
    await setAppLanguage(page, 'en')
    await page.goto('/music')
    await expect(page.getByTestId('music-track-row').first()).toBeVisible({
      timeout: 30_000,
    })
    return page
  }

  test('a sample hymn plays on the computer and seeks; a track whose file is gone says so', async ({
    browser,
  }) => {
    stopAudio = await startFakeAudioServer(AUDIO_PORT)
    const page = await openMusic(browser)
    const alert = page.getByTestId('music-now-playing').getByRole('alert')

    await test.step('a hymn plays from its file', async () => {
      await page
        .getByTestId('music-track-row')
        .filter({ hasText: 'Amazing Grace' })
        .click()
      await expect
        .poll(async () => (await audioState(page)).is_playing)
        .toBe(true)
      const playing = (await audioState(page)).current_file
      expect(playing && basename(playing)).toBe('01-amazing-grace.mp3')
      expect(existsSync(playing!)).toBe(true)
      await expect(alert).toBeHidden()
    })

    await test.step('it seeks', async () => {
      await page.getByTestId('music-progress').fill('60')
      await expect
        .poll(async () => (await audioState(page)).current_time)
        .toBeGreaterThanOrEqual(60)
    })

    await test.step('a track whose file was deleted says it can’t be played', async () => {
      const dir = join(server.dataDir, 'My music')
      mkdirSync(dir, { recursive: true })
      const file = join(dir, 'Gone.wav')
      writeFileSync(file, silentWav())
      const added = await page.request.post('/api/music/folders', {
        data: { path: dir, name: 'My music' },
      })
      expect(added.ok()).toBe(true)
      const folderId = (await added.json()).data.id as number
      await page.request.post(`/api/music/folders/${folderId}/sync`)
      rmSync(file)

      await page.reload()
      await page
        .getByTestId('music-track-row')
        .filter({ hasText: 'Gone' })
        .click()
      await expect(alert).toHaveText(
        'This track can’t be played: its file may have been moved or deleted. Rescan its folder.',
      )
      await expect
        .poll(async () => (await audioState(page)).is_playing)
        .toBe(false)

      // The next one that plays clears it.
      await page
        .getByTestId('music-track-row')
        .filter({ hasText: 'Amazing Grace' })
        .click()
      await expect(alert).toBeHidden()
    })
    await page.context().close()
  })

  test('Settings › About credits every sample hymn', async ({ browser }) => {
    const page = await openMusic(browser)
    await page.goto('/settings/about')
    const credits = page.getByTestId('credits-sample-hymns')
    for (const hymn of HYMNS) await expect(credits).toContainText(hymn)
    await expect(credits.getByRole('link', { name: 'Source' })).toHaveCount(
      HYMNS.length,
    )
    await page.context().close()
  })
})
