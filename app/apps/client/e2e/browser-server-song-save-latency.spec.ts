import {
  type APIRequestContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * A joined phone's in-browser server (T-175) answers right after a song is
 * saved and while its sync sends it (T-218): the save used to scan the whole
 * search index (~2 s) and the sync round serialize and merge the whole
 * library (~9 s), each blocking the worker. The phone holds the PC's whole
 * library, as a church's does, for those to show. A hosted CI runner runs
 * every call slower than a fast Mac, so the calls are timed against the
 * same page's idle ones.
 */

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()

/** The page's server, as the web app calls it. */
const WEB_APP_API = 'http://church-pc.invalid'
/** Long enough for the phone's sync to pick the save up and send it. */
const WATCH_MS = 12_000
/** The idle calls timed first: this machine's speed for one. */
const IDLE_MS = 3_000
/**
 * A call during the save's sync may take this many idle calls' time, and a
 * second at least: blocking the worker over the whole library took a
 * hundred times one, on any machine.
 */
const IDLE_CALLS_ALLOWED = 10

/** GET /api/screens, one call after another for `watchMs`, each timed in the page (not Playwright's round trip). */
function timeCalls(page: Page, watchMs: number): Promise<number[]> {
  return page.evaluate(
    async ({ api, watchMs }) => {
      const until = performance.now() + watchMs
      const times: number[] = []
      while (performance.now() < until) {
        const started = performance.now()
        await (await fetch(`${api}/api/screens`)).json()
        times.push(Math.round(performance.now() - started))
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      return times
    },
    { api: WEB_APP_API, watchMs },
  )
}

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

async function syncPcUntilIdle(api: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        return (await (await api.get('/api/sync/status')).json()).data
          .pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

test.describe
  .serial('A joined phone’s server after a song save', () => {
    test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      try {
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('every call answers at once while the save syncs', async ({
      browser,
    }) => {
      // The PC publishes its library to the cloud, mints a phone's link and
      // turns off.
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
      })
      const api = await pc.adminRequest()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const device = await api.post('/api/sync/cloud/devices', {
        data: {
          userId: users.find((user) => user.isSuperAdmin)?.id,
          name: 'E2E phone',
        },
      })
      const { joinUrl } = (await device.json()).data
      await syncPcUntilIdle(api)
      await api.dispose()
      await pc.stop()

      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      // Its first sync behind the open app done: the save's own sync timed.
      await waitForLibrary(page)
      const idle = await timeCalls(page, IDLE_MS)
      const budget = Math.max(1000, IDLE_CALLS_ALLOWED * median(idle))

      const lyric = `Saved on the phone ${Date.now()}`
      const song = await pageApi(page, 'POST', '/api/songs', {
        title: `E2E Quick Save ${Date.now()}`,
        slides: [{ content: `<p>${lyric}</p>`, sortOrder: 0 }],
      })
      expect(song.status, JSON.stringify(song.json)).toBe(201)
      const songId = (song.json?.data as { id: number }).id
      const presented = await pageApi(
        page,
        'POST',
        '/api/presentation/temporary-song',
        { songId, slideIndex: 0 },
      )
      expect(presented.status).toBe(200)

      // Calls made one after another while the save syncs.
      const times = await timeCalls(page, WATCH_MS)
      expect(
        Math.max(...times),
        `GET /api/screens while the save syncs (ms): ${times}; idle: ${idle}`,
      ).toBeLessThan(budget)

      // Its words are found at once (the index row is the song's rowid).
      const found = await pageApi(
        page,
        'GET',
        `/api/songs/search?q=${encodeURIComponent(lyric)}`,
      )
      expect(
        (found.json?.data as { id: number }[]).map((hit) => hit.id),
      ).toContain(songId)

      // The save did sync: nothing is left to send.
      await expect
        .poll(
          async () =>
            (
              (await pageApi(page, 'GET', '/api/sync/status')).json?.data as {
                pendingCount: number
              }
            ).pendingCount,
          { timeout: 60_000 },
        )
        .toBe(0)
      await phone.close()
    })
  })
