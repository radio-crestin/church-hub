import { gunzipSync } from 'node:zlib'
import {
  type APIRequestContext,
  type BrowserContext,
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
  findSchedule,
  findSong,
  pageApi,
  waitForApp,
  waitForChurchRead,
} from './helpers/web-app'
import { leaveChurch, openChurchMenu } from './helpers/web-sign-in'

/**
 * The web app runs the church server itself when no church PC answers
 * (T-175): a joined phone runs the server's own API on sqlite-wasm in a Web
 * Worker, reads the church from its bucket and writes through the sync
 * service, so it keeps full control with the PC off; the PC pulls its edits
 * when it comes back. With no church, it opens as a guest on the library a
 * new PC starts with.
 */

const s3 = new FakeS3()
const service = new SyncService()
/**
 * The hub, as production has it: the web app, and the sync service under
 * its `/api`. A browser can't upload a stream, so the web app's server
 * sends each write as bytes, gzipped once the service said it takes gzip
 * (its writes once failed at once, 502).
 */
const publicApp = new PublicAppServer(service.url)
const serviceUrl = `${publicApp.url}/api`
/** The church PC: a server of its own, so the spec can turn it off. */
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: serviceUrl,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
})

/** Runs the PC's sync cycles until `done` holds. */
async function syncPcUntil(
  api: APIRequestContext,
  done: () => Promise<boolean>,
) {
  await expect
    .poll(
      async () => {
        await api.post('/api/sync/now')
        return done()
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(true)
}

/** The bucket's snapshot and segments: the church's library. */
const LIBRARY_FILES = /\/(snap|log)\//
/** Rows a start's seeds create (default roles, admin, categories, settings): never a phone's to send. */
const SEEDED_TYPES = ['role', 'user', 'song_category', 'setting']

const segmentKeys = () =>
  [...s3.objects.keys()].filter((key) => key.includes('/log/'))

/** The row types a segment in the bucket changed. */
function changedTypes(key: string): string[] {
  const body = s3.objects.get(key)
  if (!body) return []
  const segment = JSON.parse(gunzipSync(body).toString('utf8')) as {
    changes: { type: string }[]
  }
  return segment.changes.map((change) => change.type)
}

async function superAdminId(api: APIRequestContext) {
  const users = (await (await api.get('/api/auth/local-users')).json())
    .data as { id: number; isSuperAdmin: boolean }[]
  return users.find((user) => user.isSuperAdmin)?.id
}

async function songTitle(api: APIRequestContext, id: number) {
  return (await (await api.get(`/api/songs/${id}`)).json()).data?.title
}

async function scheduleTitle(api: APIRequestContext, id: number) {
  return (await (await api.get(`/api/schedules/${id}`)).json()).data?.title
}

test.describe
  .serial('The web app without the church PC', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const songTitleOnPc = `E2E Offline Song ${stamp}`
    const songTitleFromPhone = `E2E Edited On The Phone ${stamp}`
    const scheduleTitleOnPc = `E2E Sunday ${stamp}`
    const scheduleTitleFromPhone = `E2E Sunday, from the phone ${stamp}`
    let songId = 0
    let scheduleId = 0
    let joinUrl = ''
    /** The bucket's segments before the phone joined: the PC's. */
    let pcSegments = new Set<string>()
    /** One phone: its browser keeps the church (OPFS, local storage). */
    let phone: BrowserContext
    let phonePage: Page

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, {
        // The web app calls the service from its own origin.
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      try {
        await phone?.close()
        await pc.dispose()
      } finally {
        // Whatever failed, the ports are let go for the next spec.
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC joins the cloud, mints a link for a phone, then turns off', async () => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()

      const song = await api.post('/api/songs', {
        data: {
          title: songTitleOnPc,
          slides: [{ content: '<p>Amazing grace</p>', sortOrder: 0 }],
        },
      })
      songId = (await song.json()).data.id
      const schedule = await api.post('/api/schedules', {
        data: { title: scheduleTitleOnPc },
      })
      scheduleId = (await schedule.json()).data.id

      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl },
      })
      expect(connected.status()).toBe(200)
      const device = await api.post('/api/sync/cloud/devices', {
        data: { userId: await superAdminId(api), name: 'E2E phone' },
      })
      expect(device.status()).toBe(201)
      joinUrl = (await device.json()).data.joinUrl
      // Short: the church's address and the token (the church isn't named).
      expect(joinUrl).toMatch(
        new RegExp(`^${publicApp.url}/[a-z0-9]+(?:-[a-z0-9]+)+/join#t=chs_`),
      )

      await syncPcUntil(
        api,
        async () =>
          (await (await api.get('/api/sync/status')).json()).data
            .pendingCount === 0,
      )
      await api.dispose()
      await pc.stop()
    })

    test('the phone opens the link and runs the whole app on its own server', async ({
      browser,
    }) => {
      phone = await browser.newContext({ ...devices['Pixel 7'] })
      phonePage = await phone.newPage()
      pcSegments = new Set(segmentKeys())
      // Reopened before its first sync read the church: its database, and
      // its start's seeds, open again before the church's rows arrive.
      s3.holdBack = LIBRARY_FILES
      try {
        await phonePage.goto(joinUrl)
        await waitForApp(phonePage)
        await phonePage.reload()
        await waitForApp(phonePage)
      } finally {
        s3.release()
        s3.holdBack = null
      }
      await expect(phonePage).toHaveURL(new RegExp(`^${publicApp.url}/`))

      // The church's library, from its bucket: its song and its program,
      // arriving behind the open app (its first sync).
      await expect
        .poll(() => findSong(phonePage, songTitleOnPc), { timeout: 120_000 })
        .toBeTruthy()
      await expect
        .poll(() => findSchedule(phonePage, scheduleTitleOnPc), {
          timeout: 60_000,
        })
        .toBeTruthy()
      // Kept on the phone from here: reopened before, it reads the church again.
      await waitForChurchRead(phonePage)
      // Signed in as the device's user, with their permissions.
      const me = await pageApi(phonePage, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: 'Super Admin' })
      // What only the PC has says so.
      expect(
        (await pageApi(phonePage, 'GET', '/api/music/folders')).status,
      ).toBe(503)
    })

    test('the phone edits a song and a program; the edits reach the cloud, and the PC, started again, pulls them', async () => {
      const page = phonePage
      // Bound now: it opens on the church without the link, from its OPFS.
      await page.goto(publicApp.url)
      await waitForApp(page)

      const id = await findSong(page, songTitleOnPc)
      const song = await pageApi(page, 'GET', `/api/songs/${id}`)
      const saved = await pageApi(page, 'POST', '/api/songs', {
        ...(song.json?.data as object),
        id,
        title: songTitleFromPhone,
        slides: [{ content: '<p>How sweet the sound</p>', sortOrder: 0 }],
      })
      expect(saved.status, JSON.stringify(saved.json)).toBe(200)
      const renamed = await pageApi(page, 'POST', '/api/schedules', {
        id: await findSchedule(page, scheduleTitleOnPc),
        title: scheduleTitleFromPhone,
      })
      expect(renamed.status, JSON.stringify(renamed.json)).toBe(200)

      // The same full-text search as on the PC, on the phone.
      const found = await pageApi(
        page,
        'GET',
        `/api/songs/search?q=${encodeURIComponent('sweet the sound')}`,
      )
      expect(
        (found.json?.data as { title: string }[]).map((s) => s.title),
      ).toContain(songTitleFromPhone)

      // Its sync sends them through the service, as the PC's would.
      await expect
        .poll(
          async () => {
            await pageApi(page, 'POST', '/api/sync/now')
            const status = (await pageApi(page, 'GET', '/api/sync/status')).json
              ?.data as { pendingCount: number; lastError: string | null }
            return status.pendingCount === 0 && status.lastError === null
          },
          { timeout: 90_000, intervals: [1000, 2000] },
        )
        .toBe(true)
      // Only its edits went up: none of its start's seeds.
      const sent = segmentKeys()
        .filter((key) => !pcSegments.has(key))
        .flatMap(changedTypes)
      expect(sent).toContain('song')
      expect(sent.filter((type) => SEEDED_TYPES.includes(type))).toEqual([])
      await test.step('the PC starts again and pulls the phone’s edits', async () => {
        await pc.start(pcEnv())
        const api = await pc.adminRequest()
        await syncPcUntil(
          api,
          async () =>
            (await songTitle(api, songId)) === songTitleFromPhone &&
            (await scheduleTitle(api, scheduleId)) === scheduleTitleFromPhone,
        )
        await api.dispose()
      })
    })

    test('an old link (a released version’s) still joins; the read path in it is never read', async ({
      browser,
    }) => {
      const api = await pc.adminRequest()
      const minted = await api.post('/api/sync/cloud/devices', {
        data: { userId: await superAdminId(api), name: 'E2E old-link phone' },
      })
      expect(minted.status()).toBe(201)
      const { churchId, token } = (await minted.json()).data
      await api.dispose()
      // The read path's secret is the service's to name: a wrong one joins.
      const fragment = new URLSearchParams({
        c: `${churchId}-${'x'.repeat(43)}`,
        t: token,
        s: serviceUrl,
      })
      const oldPhone = await browser.newContext({ ...devices['Pixel 7'] })
      try {
        const page = await oldPhone.newPage()
        await page.goto(`${publicApp.url}/join#${fragment}`)
        await waitForApp(page)
        // It runs under the church's address, as a short link's phone does.
        const slug = new URL(joinUrl).pathname.split('/')[1]
        await expect(page).toHaveURL(new RegExp(`^${publicApp.url}/${slug}/`))
        await expect
          .poll(() => findSong(page, songTitleFromPhone), { timeout: 120_000 })
          .toBeTruthy()
      } finally {
        await oldPhone.close()
      }
    })

    test('the phone leaves its church: it opens as a guest on the Church Hub library, and presents on a display it opens', async () => {
      const page = phonePage
      // Bound to its device's user: the church menu leaves the church.
      await pageApi(page, 'POST', '/api/settings/app_settings', {
        key: 'language',
        value: 'en',
      })
      await page.reload()
      await waitForApp(page)
      // On a phone the church menu is under More; no "Log out" in it, and
      // leaving is in Settings › Church Hub Cloud.
      const menu = await openChurchMenu(page)
      await expect(menu.getByText('Sign out')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await leaveChurch(page)

      expect(await findSong(page, songTitleFromPhone)).toBeUndefined()
      const me = await pageApi(page, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: 'Super Admin' })
      const library = await pageApi(page, 'GET', '/api/songs/search?q=isus')
      expect((library.json?.data as unknown[]).length).toBeGreaterThan(0)

      // It presents on a display window it opens (its own screen, or a
      // second monitor): the display reaches the server of the page that
      // opened it.
      const screens = await pageApi(page, 'GET', '/api/screens')
      const [screen] = screens.json?.data as { id: number }[]
      const [display] = await Promise.all([
        page.waitForEvent('popup'),
        page.evaluate((id) => window.open(`/screen/${id}`), screen.id),
      ])
      await waitForApp(display)
      const song = await pageApi(page, 'POST', '/api/songs', {
        title: `E2E Guest Song ${stamp}`,
        slides: [{ content: '<p>Sung in the browser</p>', sortOrder: 0 }],
      })
      const songId = (song.json?.data as { id: number }).id
      await pageApi(page, 'POST', '/api/presentation/temporary-song', {
        songId,
        slideIndex: 0,
      })
      await expect(
        display.getByText('Sung in the browser', { exact: true }).last(),
      ).toBeVisible({ timeout: 15_000 })
    })
  })
