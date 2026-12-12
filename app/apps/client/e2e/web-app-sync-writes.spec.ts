import {
  type APIRequestContext,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  pageApi,
  WEB_APP_API,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * The web app's own server (T-175) writes to the sync service on the hub's
 * origin, as hub.radiocrestin.ro has it (`/api`): there it reads the
 * service's `Accept-Encoding: gzip` and gzips what it sends. A browser
 * can't upload a stream, so each write must go as bytes: sharing a song by
 * link, sending songs to the Church Hub Library and its own sync used to
 * fail at once (502, "the link could not be created").
 */

const s3 = new FakeS3()
const service = new SyncService()
const hub = new PublicAppServer(service.url)
const pc = new ExtraServer()

/** What only the church PC has, which the phone's own server refuses. */
const PC_ONLY: [method: string, path: string][] = [
  ['POST', '/api/songs/ai-search'],
  ['POST', '/api/bible/ai-search'],
  ['POST', '/api/songs/correct-lyrics'],
  ['GET', '/api/bible/available'],
  ['GET', '/api/bible/download?url=x'],
  ['GET', '/api/media/backgrounds'],
  ['POST', '/api/media/backgrounds'],
  ['DELETE', '/api/media/backgrounds/x.jpg'],
  ['POST', '/api/presentation/temporary-image'],
  ['POST', '/api/presentation/temporary-video'],
  ['PUT', '/api/schedules/1/items/1/midi'],
  ['PUT', '/api/users/1/password'],
]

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
  .serial('The web app’s own server writes to the sync service', () => {
    test.setTimeout(300_000)

    const title = `E2E Web Writes ${Date.now()}`
    let phone: BrowserContext
    let page: Page
    let songId = 0

    test.beforeAll(async ({ browser }) => {
      // The hub's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: hub.url,
        SYNC_COMPACT_AFTER: '100000',
        LIBRARY_RATE_LIMIT_PER_MINUTE: '1000',
      })
      await hub.start()

      // The PC joins the service on the hub, publishes a song, mints a
      // phone's link and turns off.
      const serviceUrl = `${hub.url}/api`
      await pc.start({
        CHURCH_HUB_SYNC_URL: serviceUrl,
        CHURCH_HUB_PUBLIC_APP_URL: hub.url,
      })
      const api = await pc.adminRequest()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl },
      })
      expect(connected.status()).toBe(200)
      const created = await api.post('/api/songs', {
        data: {
          title,
          slides: [
            { content: '<p>Glory to God in the highest</p>', sortOrder: 0 },
          ],
        },
      })
      expect(created.status()).toBe(201)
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

      phone = await browser.newContext({ ...devices['Pixel 7'] })
      page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      await waitForLibrary(page)
      await pageApi(page, 'POST', '/api/settings/app_settings', {
        key: 'language',
        value: 'en',
      })
      songId = (await findSong(page, title)) ?? 0
      expect(songId).toBeTruthy()
    })

    test.afterAll(async () => {
      try {
        await phone?.close()
        await pc.dispose()
      } finally {
        await hub.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('a phone with the PC off shares a song by link and sends it to the library', async () => {
      await page.goto(`${hub.url}/songs/${songId}`)
      await waitForApp(page)
      await selectAction(page, 'song-actions-menu', 'song-share-link')
      const dialog = page.getByTestId('song-link-dialog')
      await expect(dialog.getByTestId('song-link-url')).toContainText('/song/')
      await dialog.getByRole('button', { name: 'Close' }).click()

      // Every write after the service's first answer goes gzipped.
      const again = await pageApi(page, 'POST', `/api/song-links/${songId}`)
      expect(again.status, JSON.stringify(again.json)).toBe(200)

      await selectAction(page, 'song-actions-menu', 'song-submit-to-library')
      const submit = page.getByTestId('submit-to-library-dialog')
      await submit.getByTestId('submit-to-library-note').fill('From a phone')
      await submit
        .getByRole('button', { name: 'Send 1 song', exact: true })
        .click()
      await expect(page.getByText('1 song sent', { exact: true })).toBeVisible()
    })

    test('a song saved on the phone reaches the church: its sync sends it', async () => {
      const saved = await pageApi(page, 'POST', '/api/songs', {
        title: `${title} phone`,
        slides: [{ content: '<p>Saved on the phone</p>', sortOrder: 0 }],
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(201)
      await expect
        .poll(
          async () => {
            await pageApi(page, 'POST', '/api/sync/now')
            const status = await pageApi(page, 'GET', '/api/sync/status')
            return (status.json?.data as { pendingCount: number } | undefined)
              ?.pendingCount
          },
          { timeout: 60_000, intervals: [1000, 2000] },
        )
        .toBe(0)
    })

    test('with the service out of reach, a link says so, and no error text reaches the page', async () => {
      await phone.route(`${hub.url}/api/sync/**`, (route) => route.abort())
      try {
        const offline = await pageApi(page, 'POST', `/api/song-links/${songId}`)
        expect(offline).toEqual({
          status: 503,
          json: { error: 'service_unreachable' },
        })
        await selectAction(page, 'song-actions-menu', 'song-share-link')
        await expect(
          page.getByTestId('song-link-dialog').getByRole('alert'),
        ).toHaveText(
          'Church Hub’s online service isn’t responding. Try again later.',
        )
        await page
          .getByTestId('song-link-dialog')
          .getByRole('button', { name: 'Close' })
          .click()
      } finally {
        await phone.unroute(`${hub.url}/api/sync/**`)
      }
    })
    test('what only the PC has answers needs_church_pc; the gallery and Bible downloads say so', async () => {
      for (const [method, path] of PC_ONLY) {
        const answer = await pageApi(
          page,
          method,
          path,
          method === 'GET' ? undefined : {},
        )
        expect(answer.status, `${method} ${path}`).toBe(503)
        expect(answer.json).toMatchObject({ code: 'needs_church_pc' })
      }
      // A gallery file itself is still read from the church's bucket.
      const file = await page.evaluate(
        async (api) =>
          (await fetch(`${api}/api/media/backgrounds/missing.jpg`)).status,
        WEB_APP_API,
      )
      expect(file).not.toBe(503)

      await page.goto(`${hub.url}/gallery`)
      await waitForApp(page)
      await expect(page.getByTestId('church-pc-page-state')).toContainText(
        'Gallery images and videos are stored on the church computer.',
      )
      await page.goto(`${hub.url}/settings/bible/translations`)
      await waitForApp(page)
      await expect(
        page.getByTestId('bible-download-needs-church-pc'),
      ).toHaveText('Bible translations are downloaded on the church computer.')
    })

    test('turning usage data off on the phone holds after a reload', async () => {
      const off = await pageApi(page, 'PUT', '/api/analytics', {
        enabled: false,
      })
      expect(off.status).toBe(200)
      const { installId } = off.json?.data as { installId: string }
      await page.reload()
      await waitForApp(page)
      const after = await pageApi(page, 'GET', '/api/analytics')
      expect(after.json?.data).toEqual({ enabled: false, installId })
    })
  })
