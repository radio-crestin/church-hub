import {
  type APIRequestContext,
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { escapeRegExp } from './helpers/escape-reg-exp'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { relayToService } from './helpers/relay-to-service'
import {
  inAppPage,
  readSidebar,
  withPage,
  writeSidebar,
} from './helpers/sidebar-setting'
import { SyncService } from './helpers/sync-service'
import {
  findSong,
  LIBRARY_TEST_TIMEOUT_MS,
  onThePc,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'
import { SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * Phones reach the church PC over WebRTC when it's online (T-174): a phone
 * that joined with a link (T-168) away from the church connects to the PC
 * through the PC's room on churchhub-backend's /signal routes, signs in with
 * its device token as its own user, and runs the full app on the PC's live
 * API and WebSocket events: a song saved on the PC reaches the phone at
 * once. With the PC out of reach, it runs the church's server itself, synced
 * through the cloud (T-175).
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve; a real phone away from the church connects by its public
// (STUN) address instead.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function setRemoteAccess(request: APIRequestContext, enabled: boolean) {
  const res = await request.put('/api/remote-access', { data: { enabled } })
  expect(res.ok()).toBe(true)
}

/**
 * The PC's own pages, that the web app shows connected to it. Not the
 * gallery: its files are in the church's storage, so it works without the PC.
 */
const PC_PAGES = [
  { id: 'livestream', path: '/livestream' },
  { id: 'music', path: '/music' },
  { id: 'live_translation', path: '/live-translation' },
]
const WHATSAPP_ID = 'custom_e2e_web_whatsapp'

/** A phone of the PC's super admin, joined with a new link: its page. */
async function adminPhone(
  browser: Browser,
  request: APIRequestContext,
): Promise<Page> {
  const users = (await (await request.get('/api/auth/local-users')).json())
    .data as { id: number; isSuperAdmin: boolean }[]
  const admin = users.find((user) => user.isSuperAdmin)
  const minted = await request.post('/api/sync/cloud/devices', {
    data: { userId: admin?.id, name: 'E2E admin phone' },
  })
  expect(minted.status()).toBe(201)
  // A laptop-sized screen: the whole sidebar is in view.
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  })
  const page = await context.newPage()
  await page.goto((await minted.json()).data.joinUrl)
  await waitForApp(page)
  return page
}

/** Runs sync cycles until the PC has published everything it queued. */
async function publishAll(request: APIRequestContext) {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        const status = (await (await request.get('/api/sync/status')).json())
          .data
        return status.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

/** Saves a song on the PC (a new one without `id`); returns its id. */
async function saveSong(
  request: APIRequestContext,
  song: { id?: number; title: string; lyrics: string },
): Promise<number> {
  const res = await request.post('/api/songs', {
    data: {
      id: song.id,
      title: song.title,
      slides: [{ content: `<p>${song.lyrics}</p>`, sortOrder: 0 }],
    },
  })
  expect(res.ok()).toBe(true)
  return (await res.json()).data.id
}

test.describe
  .serial('Phones reach the PC over WebRTC', () => {
    test.setTimeout(180_000)

    const userName = `E2E WebRTC ${Date.now()}`
    let userId = 0
    let joinUrl = ''
    let deviceId = ''
    let stopRelay = () => {}

    test.beforeAll(async ({ request }) => {
      // The public app's build (the whole app and its server) and the PC's
      // first upload of its whole library (26k songs) take a while.
      test.setTimeout(300_000)
      s3.signedWritesOnly = true
      await s3.start()
      await service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })
      stopRelay = await relayToService(service.url)
      await publicApp.start()

      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      await setRemoteAccess(request, true)
      const user = await request.post('/api/users', {
        data: { name: userName, permissions: ['songs.view'] },
      })
      userId = (await user.json()).data.user.id
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId, name: 'E2E WebRTC phone' },
      })
      expect(minted.status()).toBe(201)
      const device = (await minted.json()).data
      joinUrl = device.joinUrl
      deviceId = device.deviceId
      await publishAll(request)
    })

    test.afterAll(async ({ request }) => {
      test.setTimeout(120_000)
      try {
        await setRemoteAccess(request, false)
        // Still connected, the next spec to connect would get a 409.
        expect((await request.delete('/api/sync/cloud')).ok()).toBe(true)
        if (userId) await request.delete(`/api/users/${userId}`)
      } finally {
        // Whatever failed, the ports are let go for the next spec.
        await publicApp.stop()
        stopRelay()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the join link is short; the service names the PC’s room and its relay', async () => {
      const url = new URL(joinUrl)
      const params = new URLSearchParams(url.hash.slice(1))
      expect(url.pathname).toMatch(/^\/[a-z0-9-]+\/join$/)
      expect([...params.keys()]).toEqual(['t', 's'])
      const found = await fetch(
        `${service.url}/sync/churches/by-slug${url.pathname.replace(/\/join$/, '')}/device`,
        { headers: { Authorization: `Bearer ${params.get('t')}` } },
      )
      expect(found.status).toBe(200)
      const { pc } = (await found.json()) as {
        pc: { room: string; relayUrl: string }
      }
      expect(pc.room).toMatch(/^[\w-]{16,}$/)
      expect(pc.relayUrl).toBe(SIGNALING_RELAY_URL)
    })

    test('a joined phone gets the PC’s live API as its own user, and its songs at once', async ({
      browser,
      request,
    }) => {
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)

      // Signed in on the PC as the device's user, from elsewhere.
      const me = await pageApi(page, 'GET', '/api/auth/me')
      expect(me.json?.data).toMatchObject({ name: userName })
      expect((await pageApi(page, 'GET', '/api/system-token')).status).toBe(403)

      // The PC's WebSocket reaches the phone: a song saved on the PC is
      // announced at once, long before the cloud's next look.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const socket = new WebSocket('ws://church-pc.invalid/ws')
            const updated: number[] = []
            Object.assign(window, { e2eSongUpdates: updated })
            socket.onopen = () => resolve()
            socket.onmessage = (event) => {
              const message = JSON.parse(String(event.data))
              if (message.type === 'song_updated') {
                updated.push(message.payload.songId)
              }
            }
          }),
      )
      const title = `E2E Live ${Date.now()}`
      const id = await saveSong(request, { title, lyrics: 'Live from the PC' })
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { e2eSongUpdates: number[] })
                .e2eSongUpdates,
          ),
        )
        .toContain(id)
      // …and found by the PC's own search.
      expect(await findSong(page, title)).toBeTruthy()
      await phone.close()
    })

    test('the worship team proposes from a joined phone, and the PC gets it', async ({
      browser,
      request,
    }) => {
      const user = await request.post('/api/users', {
        data: {
          name: `E2E WebRTC worship ${Date.now()}`,
          permissions: ['songs.view', 'control_room.propose'],
        },
      })
      const proposerId = (await user.json()).data.user.id as number
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId: proposerId, name: 'E2E worship phone' },
      })
      expect(minted.status()).toBe(201)
      const title = `E2E Proposed over WebRTC ${Date.now()}`
      const songId = await saveSong(request, { title, lyrics: 'Propose me' })
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      try {
        const page = await phone.newPage()
        await page.goto((await minted.json()).data.joinUrl)
        await waitForApp(page)
        expect(await onThePc(page)).toBe(true)

        // The song's page under the church's address, reached over the PC.
        const { origin, pathname } = new URL(page.url())
        const slug = pathname.split('/')[1]
        await page.goto(`${origin}/${slug}/songs/${songId}`)
        await waitForApp(page)
        expect(await onThePc(page)).toBe(true)
        await page.getByTestId('propose-button').click()
        const dialog = page.getByTestId('propose-dialog')
        await dialog.getByTestId('propose-note').fill('From the phone')
        await dialog.getByRole('button').last().click()
        await expect(dialog).toBeHidden()

        const { data } = await (await request.get('/api/proposals')).json()
        const proposal = (
          data as { id: string; title: string; note: string }[]
        ).find((p) => p.title === title)
        expect(proposal?.note).toBe('From the phone')
        await request.post(`/api/proposals/${proposal?.id}/dismiss`)
      } finally {
        await phone.close()
        await request.delete(`/api/users/${proposerId}`)
        await request.delete(`/api/songs/${songId}`)
      }
    })

    test('a screen link from the PC is short, and a TV opens the PC’s screen by it', async ({
      browser,
      page,
      request,
    }) => {
      const screens = (await (await request.get('/api/screens')).json())
        .data as { id: number }[]
      const screenId = screens[0].id
      await setAppLanguage(page, 'en')
      await page.goto(`/settings/screens?screen=${screenId}`)
      await page.getByRole('button', { name: 'More screen actions' }).click()
      await page.getByTestId('screen-show-elsewhere').click()
      await page.getByRole('button', { name: 'Advanced' }).click()
      await page.getByTestId('screen-link-way-internet').check()
      // The church's address and the link's token: the sync service keeps
      // the PC's room and relay for it.
      const url = page.getByTestId('screen-link-url')
      await expect(url).toHaveValue(
        new RegExp(
          `^${publicApp.url}/[a-z0-9]+(?:-[a-z0-9]+)+/screen/${screenId}#g=scr_[\\w-]{22}&s=`,
        ),
      )

      const tv = await browser.newContext()
      const tvPage = await tv.newPage()
      await tvPage.goto(await url.inputValue())
      await expect(tvPage.locator('#loading-screen')).toBeHidden({
        timeout: 60_000,
      })
      expect(
        (await pageApi(tvPage, 'GET', '/api/screen-links/session')).status,
      ).toBe(200)
      await page.getByRole('button', { name: 'Disable link' }).click()
      await tv.close()
    })

    test('a shared screen’s link is under the church’s address; a viewer reads the PC’s room from the screen and watches the PC directly', async ({
      browser,
      request,
    }) => {
      const screens = (await (await request.get('/api/screens')).json())
        .data as { id: number }[]
      const shared = await request.post('/api/shared-screens', {
        data: {
          screenId: screens[0].id,
          expiresInHours: 1,
          followHidden: true,
        },
      })
      expect(shared.status()).toBe(201)
      const link = (await shared.json()).data as { id: string; url: string }
      try {
        // The join link's address, the channel (128 bits) and the relay (not
        // the hub's here); no room: the snapshots carry it.
        const slug = new URL(joinUrl).pathname.split('/')[1]
        expect(link.url).toMatch(
          new RegExp(
            `^${escapeRegExp(publicApp.url)}/${slug}/watch#c=v2[\\w-]{22}&r=${escapeRegExp(encodeURIComponent(SIGNALING_RELAY_URL))}$`,
          ),
        )
        const viewer = await (await browser.newContext()).newPage()
        await viewer.goto(link.url)
        await expect(
          viewer.getByTestId('shared-screen-viewer'),
        ).toHaveAttribute('data-via', 'direct', { timeout: 45_000 })
        await expect(viewer.getByTestId('shared-screen-stage')).toBeVisible()
        await viewer.context().close()
      } finally {
        await request.delete(`/api/shared-screens/${link.id}`)
      }
    })

    test('with the PC out of reach the phone runs the church’s server itself', async ({
      browser,
      request,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)

      // Remote access off closes the PC's room and its tunnels: the app
      // starts over on its own server, the church's library synced to it
      // behind the open app.
      await setRemoteAccess(request, false)
      await expect.poll(() => onThePc(page), { timeout: 150_000 }).toBe(false)
      await waitForApp(page)
      await waitForLibrary(page)
      const songs = await pageApi(page, 'GET', '/api/songs?limit=1')
      expect((songs.json?.data as { songs: unknown[] }).songs.length).toBe(1)

      // The PC back: the next start reaches it again.
      await setRemoteAccess(request, true)
      await page.reload()
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)
      await phone.close()
    })

    test('connected to the PC, the web app shows every page, and the PC’s pages work through it', async ({
      browser,
      request,
    }) => {
      const sidebar = await readSidebar(request)
      await writeSidebar(
        request,
        withPage(
          sidebar,
          inAppPage(WHATSAPP_ID, 'WhatsApp', 'https://web.whatsapp.com/'),
        ),
      )
      try {
        const page = await adminPhone(browser, request)
        await expect(page.locator('html')).toHaveAttribute(
          'data-app-runtime',
          'churchPc',
        )
        const nav = page.getByTestId('main-sidebar')
        for (const id of [
          ...PC_PAGES.map((pcPage) => pcPage.id),
          'gallery',
          'song_key',
          WHATSAPP_ID,
        ]) {
          await expect(nav.getByTestId(`sidebar-link-${id}`)).toBeVisible()
        }

        // Each PC page opens as on the PC, saying the PC does the work.
        for (const { id, path } of PC_PAGES) {
          await nav.getByTestId(`sidebar-link-${id}`).click()
          await expect(page).toHaveURL(new RegExp(`${path}(/|$|\\?)`))
          await expect(page.getByTestId('remote-control-notice')).toBeVisible()
          await expect(page.getByTestId('church-pc-page-state')).toHaveCount(0)
        }
        // …and reads the PC: its music library, its live translation, OBS.
        await nav.getByTestId('sidebar-link-music').click()
        await expect(
          page.getByTestId('music-track-title').filter({
            hasText: 'Amazing Grace',
          }),
        ).toBeVisible()
        await nav.getByTestId('sidebar-link-live_translation').click()
        await expect(page.getByTestId('live-translation-start')).toBeVisible()
        for (const path of [
          '/api/livestream/obs/status',
          '/api/music/player/status',
          '/api/live-translation/state',
        ]) {
          expect((await pageApi(page, 'GET', path)).status, path).toBe(200)
        }
        // Live Stream's settings (OBS, scenes) are the PC's, set from here.
        await nav.getByTestId('sidebar-link-livestream').click()
        await page.locator('a[href$="/settings/livestream/obs"]').click()
        await expect(page).toHaveURL(/\/settings\/livestream\/obs$/)

        // WhatsApp refuses to be shown inside another site: a new tab.
        await page
          .context()
          .route('https://web.whatsapp.com/**', (route) =>
            route.fulfill({ body: 'WhatsApp Web', contentType: 'text/html' }),
          )
        await nav.getByTestId(`sidebar-link-${WHATSAPP_ID}`).click()
        await expect(page.getByTestId('custom-page-new-tab')).toBeVisible()
        const [whatsApp] = await Promise.all([
          page.waitForEvent('popup'),
          page
            .getByRole('button', {
              name: /^(Open|Deschide) WhatsApp Web$/,
            })
            .click(),
        ])
        await expect(whatsApp).toHaveURL('https://web.whatsapp.com/')
        await page.context().close()
      } finally {
        await writeSidebar(request, sidebar)
      }
    })

    test('with the PC off its pages say what they need, and Reconnect finds it back', async ({
      browser,
      request,
    }) => {
      const page = await adminPhone(browser, request)
      await expect(page.locator('html')).toHaveAttribute(
        'data-app-runtime',
        'churchPc',
      )

      await setRemoteAccess(request, false)
      await expect(page.locator('html')).toHaveAttribute(
        'data-app-runtime',
        'browser',
        { timeout: 150_000 },
      )
      await waitForApp(page)
      const nav = page.getByTestId('main-sidebar')
      for (const { id } of PC_PAGES) {
        await nav.getByTestId(`sidebar-link-${id}`).click()
        await expect(page.getByTestId('church-pc-page-state')).toBeVisible()
      }
      await expect(page.getByTestId('remote-control-notice')).toHaveCount(0)

      // Still off: it says so and stays.
      const reconnect = page
        .getByTestId('church-pc-page-state')
        .getByRole('button')
      await reconnect.click()
      await expect(
        page.getByTestId('church-pc-page-state').getByRole('status'),
      ).not.toBeEmpty({ timeout: 60_000 })

      // Back on: Reconnect starts over on the PC, on the same page.
      await setRemoteAccess(request, true)
      await reconnect.click()
      await expect(page.locator('html')).toHaveAttribute(
        'data-app-runtime',
        'churchPc',
        { timeout: 60_000 },
      )
      await waitForApp(page)
      const lastPage = PC_PAGES.at(-1)?.path ?? ''
      await expect(page).toHaveURL(new RegExp(`${lastPage}$`))
      await expect(page.getByTestId('remote-control-notice')).toBeVisible()
      await page.context().close()
    })

    test('the PC says when a new link won’t reach it live', async ({
      page,
      request,
    }) => {
      await page.goto('/settings/phones')
      const hint = page.getByTestId('cloud-device-remote-off')
      await setRemoteAccess(request, false)
      await page.reload()
      await expect(hint).toBeVisible()
      await page.getByTestId('remote-access-switch').click()
      await expect(hint).toBeHidden()
    })

    test('the PC refuses a device token the service doesn’t know, and slows down guessing', async ({
      request,
    }) => {
      const statuses: number[] = []
      while (statuses.at(-1) !== 429 && statuses.length < 6) {
        const res = await request.post('/api/auth/device-login', {
          data: { token: 'not-a-device-token' },
        })
        statuses.push(res.status())
      }
      // Five refusals a minute, then 429 (a repeat run may start counted).
      expect(statuses.at(-1)).toBe(429)
      expect(statuses.slice(0, -1).every((status) => status === 401)).toBe(true)
    })

    test('revoking the device ends the phone’s session on the PC', async ({
      browser,
      request,
    }) => {
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)
      // A route that needs the session (songs.view), unlike public /me.
      const songs = async () =>
        (await pageApi(page, 'GET', '/api/songs?limit=1')).status
      expect(await songs()).toBe(200)

      const revoked = await request.delete(
        `/api/sync/cloud/devices/${deviceId}`,
      )
      expect(revoked.ok()).toBe(true)
      expect(await songs()).toBe(401)
      await phone.close()
    })
  })
