import {
  type Browser,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { escapeRegExp } from './helpers/escape-reg-exp'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * Another device shows a phone's screen over WebRTC (T-214): with the
 * church PC off, a joined phone runs the church's server itself (T-175) and
 * makes a screen link; a TV opens it, connects to the phone through the
 * phone's room on the signaling relay, signs in with the link alone and
 * shows what the phone puts live. Revoking the link cuts the TV off.
 *
 * The link is short (`/<slug>/screen/<id>#g=…`): the sync service keeps
 * where the screen is reached, and the TV asks once, then remembers it. A
 * long link (`/screen/<id>#r=…&h=…&g=…`, made before) still works.
 */

// Chromium hides its host addresses behind mDNS names the other peer can't
// resolve here; real devices connect by their public (STUN) address.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
const pc = new ExtraServer()
/** The sync service's answer to where a short screen link is reached. */
const LOOKUP = '**/sync/churches/by-slug/*/screen-link'

test.describe
  .serial('A screen link from a phone, with the PC off', () => {
    test.setTimeout(300_000)

    const lyrics = `Shown on the TV ${Date.now()}`
    let joinUrl = ''
    let phone: BrowserContext
    let phonePage: Page
    let tv: BrowserContext
    let tvPage: Page
    let screenLink = ''
    let slug = ''
    let screenId = 0

    /** What a TV shows when it opens `link` in a browser of its own. */
    async function openOnNewTv(
      browser: Browser,
      link: string,
      blockLookup = false,
    ) {
      const context = await browser.newContext()
      if (blockLookup) await context.route(LOOKUP, (route) => route.abort())
      const page = await context.newPage()
      await page.goto(link)
      return { context, page }
    }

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
        await tv?.close()
        await phone?.close()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC mints a phone’s link, publishes the church, then turns off', async () => {
      // The sync service is the signaling relay too (its /signal routes).
      await pc.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
        CHURCH_HUB_SIGNALING_URL: service.url,
      })
      const api = await pc.adminRequest()
      expect(
        (
          await api.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)
      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const admin = users.find((user) => user.isSuperAdmin)
      const device = await api.post('/api/sync/cloud/devices', {
        data: { userId: admin?.id, name: 'E2E screen phone' },
      })
      expect(device.status()).toBe(201)
      joinUrl = (await device.json()).data.joinUrl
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
      await api.dispose()
      await pc.stop()
    })

    test('the phone makes a screen link and a TV opens it', async ({
      browser,
    }) => {
      phone = await browser.newContext({ ...devices['Pixel 7'] })
      phonePage = await phone.newPage()
      await phonePage.goto(joinUrl)
      await waitForApp(phonePage)
      await pageApi(phonePage, 'POST', '/api/settings/app_settings', {
        key: 'language',
        value: 'en',
      })

      const screens = await pageApi(phonePage, 'GET', '/api/screens')
      const [screen] = screens.json?.data as { id: number }[]
      screenId = screen.id
      await phonePage.goto(
        `${publicApp.url}/settings/screens?screen=${screen.id}`,
      )
      await waitForApp(phonePage)
      await phonePage
        .getByRole('button', { name: 'More screen actions' })
        .click()
      await phonePage.getByTestId('screen-show-elsewhere').click()
      const url = phonePage.getByTestId('screen-link-url')
      // Short: the church's address, the screen, and in the fragment the
      // link's own 128-bit token (never the phone's session) and the sync
      // service (left out only for the hub's). No relay, no room.
      // The phone's server may still be busy finishing its first start.
      slug = new URL(joinUrl).pathname.split('/')[1]
      await expect(url).toHaveValue(
        new RegExp(
          `^${escapeRegExp(publicApp.url)}/${slug}/screen/${screen.id}#g=scr_[\\w-]{22}&s=${escapeRegExp(encodeURIComponent(service.url))}$`,
        ),
        { timeout: 30_000 },
      )
      screenLink = await url.inputValue()
      // A phone has no address on the network: the internet way only.
      await expect(
        phonePage.getByRole('button', { name: 'Advanced' }),
      ).toHaveCount(0)

      tv = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      tvPage = await tv.newPage()
      await tvPage.goto(screenLink)
      await expect(tvPage.locator('#loading-screen')).toBeHidden({
        timeout: 60_000,
      })
      // Signed in with the link: what a screen reads, nothing more.
      expect(
        (await pageApi(tvPage, 'GET', '/api/screen-links/session')).status,
      ).toBe(200)
      expect((await pageApi(tvPage, 'GET', '/api/users')).status).toBe(403)
      expect(
        (await pageApi(tvPage, 'POST', '/api/presentation/clear')).status,
      ).toBe(403)
    })

    test('the phone goes live with a song and the TV shows it', async () => {
      const song = await pageApi(phonePage, 'POST', '/api/songs', {
        title: `E2E Screen Link Song ${Date.now()}`,
        slides: [{ content: `<p>${lyrics}</p>`, sortOrder: 0 }],
      })
      const songId = (song.json?.data as { id: number }).id
      const live = await pageApi(
        phonePage,
        'POST',
        '/api/presentation/temporary-song',
        {
          songId,
          slideIndex: 0,
        },
      )
      expect(live.status).toBe(200)
      await expect(
        tvPage.getByText(lyrics, { exact: true }).last(),
      ).toBeVisible({
        timeout: 20_000,
      })
    })

    test('the TV remembers where the screen is: a reload needs no lookup', async () => {
      await tv.route(LOOKUP, (route) => route.abort())
      await tvPage.reload()
      await expect(
        tvPage.getByText(lyrics, { exact: true }).last(),
      ).toBeVisible({ timeout: 60_000 })
      await tv.unroute(LOOKUP)
    })

    test('a long link (as made before) still shows the screen', async ({
      browser,
    }) => {
      const token = new URLSearchParams(screenLink.split('#')[1]).get('g')
      const kept = await fetch(
        `${service.url}/sync/churches/by-slug/${slug}/screen-link`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      expect(kept.status).toBe(200)
      const reach = (await kept.json()) as {
        relayUrl: string
        room: string
        pcRoom: string | null
      }
      const fragment = new URLSearchParams({
        r: reach.relayUrl,
        h: reach.room,
        g: token ?? '',
        ...(reach.pcRoom && { p: reach.pcRoom }),
      })
      const old = await openOnNewTv(
        browser,
        `${publicApp.url}/screen/${screenId}#${fragment}`,
        true,
      )
      await expect(
        old.page.getByText(lyrics, { exact: true }).last(),
      ).toBeVisible({ timeout: 60_000 })
      await old.context.close()
    })

    test('a short link the service doesn’t know, or can’t be asked about, says so', async ({
      browser,
    }) => {
      const unknown = await openOnNewTv(
        browser,
        screenLink.replace(/#g=scr_[\w-]+/, `#g=scr_${'x'.repeat(22)}`),
      )
      await expect(
        unknown.page.getByText('This screen link no longer works'),
      ).toBeVisible({ timeout: 30_000 })
      await unknown.context.close()

      const offline = await openOnNewTv(browser, screenLink, true)
      await expect(
        offline.page.getByText(
          'Can’t find this screen because Church Hub isn’t responding',
        ),
      ).toBeVisible({ timeout: 30_000 })
      await expect(
        offline.page.getByText(
          'Check this device’s internet connection. The app will try again automatically.',
        ),
      ).toBeVisible()
      await offline.context.close()

      // In Romanian too, on a TV whose language is set.
      const romanian = await browser.newContext()
      await romanian.addInitScript(() =>
        localStorage.setItem('church-hub-language', 'ro'),
      )
      await romanian.route(LOOKUP, (route) => route.abort())
      const roPage = await romanian.newPage()
      await roPage.goto(screenLink)
      await expect(
        roPage.getByText('Nu găsim acest ecran fiindcă Church Hub nu răspunde'),
      ).toBeVisible({ timeout: 30_000 })
      await expect(
        roPage.getByText(
          'Verifică conexiunea la internet a acestui dispozitiv. Aplicația va încerca din nou automat.',
        ),
      ).toBeVisible()
      await romanian.close()
    })

    test('revoking the link cuts the TV off', async ({ browser }) => {
      await phonePage.getByRole('button', { name: 'Disable link' }).click()
      // Revoked (the phone's server may still be busy with the new song)…
      await expect(phonePage.getByTestId('screen-link-modal')).toHaveCount(0, {
        timeout: 30_000,
      })
      // …the TV is cut off at once: the phone closes its channel, not only
      // its connection (which would end only when its ICE times out).
      await expect(tvPage.getByText(lyrics, { exact: true })).toHaveCount(0, {
        timeout: 5_000,
      })
      // It comes back to the phone once more, to hear the link was revoked.
      await expect(
        tvPage.getByText('This screen link no longer works'),
      ).toBeVisible({ timeout: 60_000 })
      // The sync service forgot it: a new device hears so at once.
      const fresh = await openOnNewTv(browser, screenLink)
      await expect(
        fresh.page.getByText('This screen link no longer works'),
      ).toBeVisible({ timeout: 30_000 })
      await fresh.context.close()
    })
  })
