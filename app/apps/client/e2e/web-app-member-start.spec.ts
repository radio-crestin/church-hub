import {
  type APIRequestContext,
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { pcRoomOpen } from './helpers/pc-room-open'
import { PublicAppServer } from './helpers/public-app'
import { relayToService } from './helpers/relay-to-service'
import { SyncService } from './helpers/sync-service'
import { onThePc, waitForApp } from './helpers/web-app'

/**
 * A church member's start waits on the PC no longer than it must: the app's
 * code downloads while the phone connects to the PC, not after; and once
 * the relay says the PC's room isn't open, the phone runs the church's
 * server itself at once, without waiting out the connection's own steps.
 * docs/web-app-boot-measurements.md measures both.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve (pc-over-webrtc.spec.ts).
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** The relay's refusal of an offer, made slow as on a poor link. */
const SLOW_OFFER_MS = 10_000
/** The relay's check, made slow: it must never hold up a PC that answers. */
const SLOW_CHECK_MS = 15_000

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function setRemoteAccess(request: APIRequestContext, enabled: boolean) {
  const res = await request.put('/api/remote-access', { data: { enabled } })
  expect(res.ok()).toBe(true)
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

/** The page's marks (markStep) and the router's request, in ms of its timeline. */
function startOf(page: Page, routerFile: string) {
  return page.evaluate((file) => {
    const mark = (step: string) =>
      performance.getEntriesByName(`church-hub:${step}`)[0]?.startTime ?? NaN
    const router = performance
      .getEntriesByType('resource')
      .find((entry) => new URL(entry.name).pathname === file)
    return {
      appStart: mark('app-start'),
      pcTried: mark('pc-tried'),
      routerRequested: router?.startTime ?? NaN,
    }
  }, routerFile)
}

test.describe
  .serial('A church member’s start', () => {
    test.setTimeout(180_000)

    let userId = 0
    let joinUrl = ''
    let stopRelay = () => {}

    /** A member's phone, joined: its page, open on the PC. */
    async function memberOnThePc(browser: Browser): Promise<Page> {
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const page = await phone.newPage()
      await page.goto(joinUrl)
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)
      return page
    }

    test.beforeAll(async ({ request }) => {
      // The public app's build and the PC's first upload of its library.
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
        data: {
          name: `E2E member start ${Date.now()}`,
          permissions: ['songs.view'],
        },
      })
      userId = (await user.json()).data.user.id
      const minted = await request.post('/api/sync/cloud/devices', {
        data: { userId, name: 'E2E member phone' },
      })
      expect(minted.status()).toBe(201)
      joinUrl = (await minted.json()).data.joinUrl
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

    test('downloads the app’s code while the phone connects to the PC', async ({
      browser,
    }) => {
      const page = await memberOnThePc(browser)
      await page.reload()
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)

      const start = await startOf(page, await publicApp.chunkPath('router'))
      // In the connection's first half, not after it (before: 0.3 ms after).
      expect(start.routerRequested - start.appStart).toBeLessThan(
        (start.pcTried - start.appStart) / 2,
      )
      await page.context().close()
    })

    test('reaches a PC that answers however slow the relay’s check is', async ({
      browser,
    }) => {
      const page = await memberOnThePc(browser)
      await page.context().route('**/signal/*/check', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, SLOW_CHECK_MS))
        await route.continue()
      })
      await page.reload()
      await waitForApp(page)
      expect(await onThePc(page)).toBe(true)
      const start = await startOf(page, await publicApp.chunkPath('router'))
      expect(start.pcTried - start.appStart).toBeLessThan(SLOW_CHECK_MS / 2)
      await page.context().close()
    })

    test('does not wait out the connection once the relay says the PC’s room isn’t open', async ({
      browser,
      request,
    }) => {
      const page = await memberOnThePc(browser)
      // The connection's own steps are slow; the relay's check is not.
      await page.context().route('**/signal/*/offer', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, SLOW_OFFER_MS))
        await route.continue()
      })
      await setRemoteAccess(request, false)
      await expect.poll(() => pcRoomOpen(request)).toBe(false)
      // The tunnel closed with the room: the page moved to its own server.
      await expect.poll(() => onThePc(page), { timeout: 60_000 }).toBe(false)

      await page.reload()
      await waitForApp(page)
      expect(await onThePc(page)).toBe(false)
      const start = await startOf(page, await publicApp.chunkPath('router'))
      expect(start.pcTried - start.appStart).toBeLessThan(SLOW_OFFER_MS / 2)
      await page.context().close()
    })
  })
