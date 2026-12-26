import { readdirSync } from 'node:fs'
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { answerOf } from './helpers/heavy-work/answer-of'
import { breakJob } from './helpers/heavy-work/break-job'
import {
  inventedSongs,
  inventedTitle,
} from './helpers/heavy-work/invented-songs'
import { publishInventedSongs } from './helpers/heavy-work/publish-invented-songs'
import { readRow } from './helpers/heavy-work/read-row'
import { setAutoUpdate } from './helpers/song-folder-source'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import en from '../src/i18n/locales/en/songDiscovery.json' with { type: 'json' }

/**
 * What a heavy job (docs/heavy-work.md) shows and when it runs: a song sync
 * that keeps stopping says so on its own page alone, where it is tried
 * again, and what starts by itself waits while something is on the
 * projector. The slides beside them: slides-under-heavy-work.api.spec.ts.
 */

test.describe.configure({ mode: 'serial', timeout: 180_000 })

const SLOW = { timeout: 60_000 }
const SONGS = 300

const s3 = new FakeS3()
const server = new ExtraServer()
const folder = makeTempDir('church-hub-own-page-')
let api: APIRequestContext
let context: BrowserContext
let page: Page

/** No song source but the test's own. */
const env = () => ({
  CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
  CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${s3.endpoint}/song-sources`,
})

const songsOf = (round: string) =>
  readRow<{ count: number }>(
    server.databasePath,
    "SELECT count(*) AS count FROM songs WHERE title LIKE ? || ' %'",
    round,
  ).count

test.beforeAll(async ({ browser }) => {
  await s3.start()
  await server.start({ ...env(), CHURCH_HUB_SONG_UPDATES_AT_START: 'false' })
  api = await server.adminRequest()
  context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  page = await context.newPage()
  await setAppLanguage(page, 'en')
})

test.afterAll(async () => {
  await context?.close()
  await api?.dispose()
  await server.dispose()
  await s3.stop()
  removeTempDir(folder)
})

test('a song sync that keeps stopping says so on its own page alone, and is tried again there', async () => {
  await publishInventedSongs(api, s3, 'Stopped', SONGS)
  await setAutoUpdate(api, true)
  await page.goto('/songs/discover')
  const notice = page.getByTestId('song-sync-stopped')
  await expect(notice).toBeHidden()

  await answerOf(await api.post('/api/song-sources/updates/run', { data: {} }))
  for (const attempt of [1, 2, 3]) {
    await breakJob(api, 'song-updates', { attempt })
  }
  await expect(notice).toContainText(en.stopped.title, SLOW)
  await expect(notice).toContainText(en.stopped.text)

  // The other pages say nothing of it, and work.
  for (const other of ['/songs', '/present', '/bible']) {
    await page.goto(other)
    await expect(page.getByTestId('sidebar-link-chat')).toBeVisible(SLOW)
    await expect(page.getByText(en.stopped.title)).toHaveCount(0)
  }

  await page.goto('/songs/discover')
  await page.getByTestId('song-sync-try-again').click()
  await expect(notice).toBeHidden(SLOW)
  await expect.poll(() => songsOf('Stopped'), SLOW).toBe(SONGS)
})

test('what starts by itself waits while a slide is on the projector', async () => {
  // How often what starts by itself asks whether it may.
  const soon = '300'
  await server.stop()
  await server.start({
    ...env(),
    CHURCH_HUB_SONG_UPDATES_AT_START: soon,
    CHURCH_HUB_BACKUP_CHECK_MS: soon,
  })
  await answerOf(
    await api.post('/api/songs/batch', {
      data: { songs: inventedSongs('Shown', 1) },
    }),
  )
  const { id: songId } = readRow<{ id: number }>(
    server.databasePath,
    'SELECT id FROM songs WHERE title = ?',
    inventedTitle('Shown', 0),
  )
  await answerOf(
    await api.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    }),
  )

  const sourceId = await publishInventedSongs(api, s3, 'Waited', SONGS)
  await answerOf(
    await api.put(`/api/song-sources/${sourceId}/sync`, {
      data: { enabled: true },
    }),
  )
  await answerOf(
    await api.put('/api/backup/config', {
      data: {
        localBackupPath: folder,
        autoBackupEnabled: true,
        intervalHours: 24,
      },
    }),
  )
  // Both ask as often, and are told to wait.
  const askedAt = server.log.length
  const toldToWait = () =>
    server.log.slice(askedAt).split('A service is live').length - 1
  await expect.poll(toldToWait, SLOW).toBeGreaterThan(4)
  expect(songsOf('Waited')).toBe(0)
  expect(readdirSync(folder)).toEqual([])

  await answerOf(await api.post('/api/presentation/clear'))
  await expect.poll(() => songsOf('Waited'), SLOW).toBe(SONGS)
  await expect.poll(() => readdirSync(folder).length, SLOW).toBe(1)
})

test('a delete or a comparison that keeps stopping says so, and is tried again', async () => {
  const stopEachTry = async (job: string) => {
    for (const attempt of [1, 2, 3]) await breakJob(api, job, { attempt })
  }
  const songs = inventedSongs('Kept', 60)
  const { id: categoryId } = await answerOf<{ id: number }>(
    await api.post('/api/categories', { data: { name: 'Kept' } }),
  )
  await answerOf(
    await api.post('/api/songs/batch', { data: { songs, categoryId } }),
  )

  const remove = () => api.delete(`/api/categories/${categoryId}`, SLOW)
  const [removed] = await Promise.all([remove(), stopEachTry('songs-delete')])
  expect(removed.status()).toBe(503)
  expect(await removed.json()).toEqual({ error: 'heavy_job_stopped' })

  // Never "new" songs, which would be added a second time.
  const compare = () =>
    api.post('/api/songs/discovery/match', {
      ...SLOW,
      data: {
        candidates: [
          { tempId: 'a', title: inventedTitle('Shown', 0), lyrics: 'Shown' },
        ],
      },
    })
  const [compared] = await Promise.all([
    compare(),
    stopEachTry('songs-exact-match'),
  ])
  expect(compared.status()).toBe(503)
  expect(await compared.json()).toEqual({ error: 'heavy_job_stopped' })

  const [match] = await answerOf<Array<{ verdict: string }>>(await compare())
  expect(match.verdict).toMatch(/^exact/)
  await answerOf(await remove())
  expect(songsOf('Kept')).toBe(0)
})
