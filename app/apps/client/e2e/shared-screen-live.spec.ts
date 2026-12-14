import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { escapeRegExp } from './helpers/escape-reg-exp'
import { withDatabase } from './helpers/plain-secrets'
import { PublicAppServer } from './helpers/public-app'
import { openSealed } from './helpers/sealed-secrets'
import { relayOnly, sharedScreenRoom } from './helpers/shared-screen-viewers'
import { startSignalingRelay } from './helpers/signaling-relay'
import {
  SERVER_BASE_URL,
  SIGNALING_RELAY_URL,
  TEST_DB_PATH,
} from '../playwright.config'

/**
 * Shared screens (T-3028): a link anyone watches one of the church's
 * screens live with, in the public web app. The PC sends small snapshots
 * and the content they point at once, by hash, to the relay, which fans
 * them out; a viewer draws the screen itself, as the projector does. A
 * slide change reaches it quickly, also on a slow, lossy connection; the
 * program's coming songs are already there; a revoke ends it within
 * seconds; and a viewer can control nothing. The link is short
 * (`/watch#c=v2…`): a viewer near the church reads the PC's room from the
 * first snapshot; links made before (`#c=v1…&r=…&p=…`) still open.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve; a real viewer connects by its real address.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** A slide change reaches a viewer within this, through the relay. */
const LIVE_MS = 3000
/** …and within this on a slow, lossy phone connection. */
const THROTTLED_MS = 8000

const publicApp = new PublicAppServer()
let stopRelay: () => Promise<void> = async () => {}

interface Share {
  id: string
  url: string
}

async function firstScreenId(request: APIRequestContext): Promise<number> {
  const screens = (await (await request.get('/api/screens')).json()).data as {
    id: number
  }[]
  return screens[0].id
}

async function saveSong(request: APIRequestContext, lines: string[]) {
  const res = await request.post('/api/songs', {
    data: {
      title: `E2E Shared Screen ${Date.now()} ${Math.random()}`,
      slides: lines.map((line, sortOrder) => ({
        content: `<p>${line}</p>`,
        sortOrder,
      })),
    },
  })
  expect(res.ok()).toBe(true)
  return (await res.json()).data.id as number
}

const present = (request: APIRequestContext, songId: number) =>
  request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })

const next = (request: APIRequestContext) =>
  request.post('/api/presentation/navigate-temporary', {
    data: { direction: 'next', requestTimestamp: Date.now() },
  })

async function share(
  request: APIRequestContext,
  screenId: number,
  followHidden = true,
): Promise<Share> {
  const res = await request.post('/api/shared-screens', {
    data: { screenId, expiresInHours: 3, followHidden },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data
}

/**
 * A viewer page of `url`, through the relay only (relayOnly) unless
 * `direct`: then it watches the PC directly once it can.
 */
async function openViewer(
  browser: Browser,
  url: string,
  { direct = false } = {},
) {
  const context = await browser.newContext()
  if (!direct) await relayOnly(context)
  const page = await context.newPage()
  await page.goto(url)
  return page
}

/**
 * Makes a share one an older version made: no channel version, so the PC
 * publishes it on its v1 channel, as it does a share made before short links.
 */
function madeBeforeShortLinks(id: string) {
  withDatabase(TEST_DB_PATH, (db) => {
    db.exec('PRAGMA busy_timeout = 5000')
    const { value } = db
      .prepare("SELECT value FROM server_secrets WHERE key = 'shared_screens'")
      .get() as { value: string }
    const shares = JSON.parse(
      openSealed(TEST_DB_PATH, value, 'server_secrets.value:shared_screens'),
    ) as { id: string; channelVersion?: number }[]
    const older = shares.map(({ channelVersion, ...share }) =>
      share.id === id ? share : { ...share, channelVersion },
    )
    // Unsealed, which the server reads too; its next write seals it again.
    db.prepare(
      "UPDATE server_secrets SET value = ? WHERE key = 'shared_screens'",
    ).run(JSON.stringify(older))
  })
}

const channelOf = (url: string) =>
  new URLSearchParams(new URL(url).hash.slice(1)).get('c') as string

/**
 * The slide `to` is on screen in place of `from`: `from` gone, `to` shown.
 * `to` alone proves nothing: the screen's "next" section shows it ahead.
 */
async function expectSlideChanged(
  page: Page,
  { from, to }: { from: string; to: string },
  within: number,
) {
  await expect(page.getByText(from, { exact: true })).toHaveCount(0, {
    timeout: within,
  })
  await expect(page.getByText(to, { exact: true }).last()).toBeVisible()
}

/** How long the viewer takes to move from slide `from` to `to` once `change` is sent. */
async function timeToShow(
  page: Page,
  change: () => Promise<unknown>,
  slides: { from: string; to: string },
  within: number,
) {
  const started = Date.now()
  await change()
  await expectSlideChanged(page, slides, within)
  return Date.now() - started
}

test.describe
  .serial('A screen shared live', () => {
    test.setTimeout(240_000)

    test.beforeAll(async () => {
      test.setTimeout(400_000)
      stopRelay = await startSignalingRelay(
        SIGNALING_RELAY_URL,
        `${SERVER_BASE_URL},${publicApp.url}`,
      )
      await publicApp.start()
    })

    test.afterAll(async ({ request }) => {
      const links = (await (await request.get('/api/shared-screens')).json())
        .data as Share[]
      for (const link of links) {
        await request.delete(`/api/shared-screens/${link.id}`)
      }
      await request.post('/api/presentation/clear-temporary')
      await publicApp.stop()
      await stopRelay()
    })

    test('made in Settings › Screens, watched through the relay, deleted from Shared links', async ({
      page,
      request,
      browser,
    }) => {
      const tag = Date.now()
      const songId = await saveSong(request, [
        `First line ${tag}`,
        `Second line ${tag}`,
      ])
      expect((await present(request, songId)).ok()).toBe(true)

      const screenId = await firstScreenId(request)
      await setAppLanguage(page, 'en')
      await page.goto(`/settings/screens?screen=${screenId}`)
      await page.getByRole('button', { name: 'More screen actions' }).click()
      await page.getByTestId('screen-share-live').click()
      // The dialog opens on the screen step, with this screen picked.
      const modal = page.getByTestId('share-dialog')
      await expect(
        modal
          .locator(
            `[data-testid="share-screen-option"][data-screen-id="${screenId}"]`,
          )
          .getByRole('radio'),
      ).toBeChecked()
      await modal.getByTestId('share-screen-create').click()
      const url = await modal.getByTestId('share-screen-url').inputValue()
      await modal.getByTestId('share-done').click()
      const links = (await (await request.get('/api/shared-screens')).json())
        .data as { id: string; url: string }[]
      const linkId = links.find((link) => link.url === url)?.id
      await page.goto('/settings/shared-links')
      const row = page.locator(`[data-link-id="${linkId}"]`)
      // Short: the channel (128 bits) and the relay, which isn't the hub's.
      expect(url).toMatch(
        new RegExp(
          `^${escapeRegExp(publicApp.url)}/watch#c=v2[\\w-]{22}&r=${escapeRegExp(encodeURIComponent(SIGNALING_RELAY_URL))}$`,
        ),
      )

      const viewer = await openViewer(browser, url)
      await expect(
        viewer.getByText(`First line ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: 30_000 })
      await expect(viewer.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'relay',
      )
      await expect(row.getByTestId('share-screen-viewers')).toHaveText(
        '1 watching',
        { timeout: 15_000 },
      )

      const latency = await timeToShow(
        viewer,
        () => next(request),
        { from: `First line ${tag}`, to: `Second line ${tag}` },
        LIVE_MS,
      )
      test.info().annotations.push({
        type: 'latency',
        description: `relay: ${latency} ms from the API call to the viewer showing it`,
      })

      await row.getByTestId('share-screen-link-delete').click()
      await row.getByTestId('share-screen-link-delete-confirm').click()
      await expect(viewer.getByTestId('shared-screen-notice')).toHaveAttribute(
        'data-notice',
        'revokedHint',
        { timeout: 5000 },
      )
      await expect(viewer.getByText('This link no longer works')).toBeVisible()
      // Opened again, it stays revoked.
      await viewer.reload()
      await expect(viewer.getByTestId('shared-screen-notice')).toBeVisible({
        timeout: 15_000,
      })
      await viewer.context().close()
    })

    test('a viewer can only watch: the relay takes nothing from it, its page controls nothing', async ({
      request,
      browser,
    }) => {
      const link = await share(request, await firstScreenId(request))
      const viewer = await openViewer(browser, link.url)
      await expect(viewer.getByTestId('shared-screen-stage')).toBeVisible({
        timeout: 30_000,
      })
      const channel = new URLSearchParams(link.url.split('#')[1]).get('c')
      const statuses = await viewer.evaluate(
        async ({ relay, channel }) => {
          const call = async (path: string, method: string, body?: string) =>
            (await fetch(`${relay}${path}`, { method, body })).status
          return [
            await call(`/shared-screens/${channel}/snapshot`, 'PUT', '{}'),
            await call(`/shared-screens/${channel}`, 'DELETE'),
            // The page's own address for the church server answers no control.
            (
              await fetch('http://church-pc.invalid/api/presentation/clear', {
                method: 'POST',
              })
            ).status,
          ]
        },
        { relay: SIGNALING_RELAY_URL, channel },
      )
      expect(statuses).toEqual([401, 401, 403])
      await viewer.context().close()
      await request.delete(`/api/shared-screens/${link.id}`)
    })

    test('on a slow, lossy connection the slide still arrives; a lost relay says it is reconnecting, then catches up', async ({
      request,
      browser,
    }) => {
      const tag = Date.now()
      const songId = await saveSong(request, [
        `Slow first ${tag}`,
        `Slow second ${tag}`,
        `Slow third ${tag}`,
      ])
      await present(request, songId)
      const link = await share(request, await firstScreenId(request))
      // A weak phone signal from the first byte (throttling applies to the
      // requests made after it): Fast 3G's 562 ms and 180 kB/s, and 5% of
      // packets lost.
      const context = await browser.newContext()
      await relayOnly(context)
      const viewer = await context.newPage()
      const cdp = await context.newCDPSession(viewer)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 562,
        downloadThroughput: 180 * 1024,
        uploadThroughput: 84 * 1024,
        packetLoss: 5,
      })
      const opened = Date.now()
      await viewer.goto(link.url)
      await expect(
        viewer.getByText(`Slow first ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: 90_000 })
      test.info().annotations.push({
        type: 'latency',
        description: `throttled: page opened to first slide in ${Date.now() - opened} ms`,
      })

      const latency = await timeToShow(
        viewer,
        () => next(request),
        { from: `Slow first ${tag}`, to: `Slow second ${tag}` },
        THROTTLED_MS,
      )
      test.info().annotations.push({
        type: 'latency',
        description: `throttled (562 ms, 180 kB/s, 5% loss): ${latency} ms`,
      })

      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      })

      // The relay goes away (a restart, the church's internet): after a short
      // grace the viewer says so, keeping the slide; once the relay is back,
      // the slide changed meanwhile shows.
      await stopRelay()
      await expect(viewer.getByTestId('shared-screen-status')).toHaveAttribute(
        'data-status',
        'reconnecting',
        { timeout: 15_000 },
      )
      await expect(viewer.getByText('Reconnecting…')).toBeVisible()
      await expect(
        viewer.getByText(`Slow second ${tag}`, { exact: true }).last(),
      ).toBeVisible()
      await next(request)
      stopRelay = await startSignalingRelay(
        SIGNALING_RELAY_URL,
        `${SERVER_BASE_URL},${publicApp.url}`,
      )
      // Back once its next try comes: it waits up to 12.5 s between tries
      // while the relay is away (backoff), so phones don't all retry at once.
      await expectSlideChanged(
        viewer,
        { from: `Slow second ${tag}`, to: `Slow third ${tag}` },
        45_000,
      )
      await expect(viewer.getByTestId('shared-screen-status')).toHaveCount(0)
      await viewer.context().close()
      await request.delete(`/api/shared-screens/${link.id}`)
    })

    test("a program's coming songs are preloaded: the next one shows with no download", async ({
      request,
      browser,
    }) => {
      const tag = Date.now()
      const first = await saveSong(request, [`Program first ${tag}`])
      const second = await saveSong(request, [`Program second ${tag}`])
      const program = await request.post('/api/schedules', {
        data: { title: `E2E Shared Program ${tag}` },
      })
      const programId = (await program.json()).data.id
      for (const songId of [first, second]) {
        const added = await request.post(`/api/schedules/${programId}/items`, {
          data: { songId },
        })
        expect(added.status()).toBe(201)
      }
      expect(
        (
          await request.post(`/api/schedules/${programId}/steps/0/present`)
        ).ok(),
      ).toBe(true)

      const link = await share(request, await firstScreenId(request))
      const viewer = await openViewer(browser, link.url)
      await expect(
        viewer.getByText(`Program first ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: 30_000 })
      // Every blob it needs has come; from now on no content is downloaded.
      await viewer.waitForTimeout(2000)
      const downloads: string[] = []
      await viewer.route('**/shared-screens/*/blobs/*', (route) => {
        downloads.push(route.request().url())
        return route.abort()
      })
      await request.post(`/api/schedules/${programId}/steps/1/present`)
      await expect(
        viewer.getByText(`Program second ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: LIVE_MS })
      expect(downloads).toEqual([])
      await viewer.context().close()
      await request.delete(`/api/shared-screens/${link.id}`)
    })

    test('near the church a viewer watches the PC directly, over WebRTC', async ({
      request,
      browser,
    }) => {
      const tag = Date.now()
      const songId = await saveSong(request, [
        `Direct first ${tag}`,
        `Direct second ${tag}`,
      ])
      await present(request, songId)
      const link = await share(request, await firstScreenId(request))
      // The link names no room: the viewer reads it from the first snapshot.
      expect([
        ...new URLSearchParams(new URL(link.url).hash.slice(1)).keys(),
      ]).toEqual(['c', 'r'])
      const viewer = await openViewer(browser, link.url, { direct: true })
      await expect(viewer.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'direct',
        { timeout: 45_000 },
      )
      const latency = await timeToShow(
        viewer,
        () => next(request),
        { from: `Direct first ${tag}`, to: `Direct second ${tag}` },
        LIVE_MS,
      )
      test.info().annotations.push({
        type: 'latency',
        description: `direct (WebRTC, same machine): ${latency} ms`,
      })
      // Revoked, it ends on the direct connection too.
      await request.delete(`/api/shared-screens/${link.id}`)
      await expect(viewer.getByTestId('shared-screen-notice')).toBeVisible({
        timeout: 10_000,
      })
      await viewer.context().close()
    })

    test('a viewer whose PC’s room reads closed keeps watching through the relay', async ({
      request,
      browser,
    }) => {
      const tag = Date.now()
      const songId = await saveSong(request, [
        `Closed room first ${tag}`,
        `Closed room second ${tag}`,
      ])
      await present(request, songId)
      const link = await share(request, await firstScreenId(request))
      const context = await browser.newContext()
      // The relay's answers for a room whose host it doesn't see (signal
      // hostSeen): closed at the first check; open at the next, but closed
      // again by the time the offer comes.
      const asked: string[] = []
      await context.route('**/signal/*/check', (route) => {
        asked.push('check')
        return route.fulfill({ json: { active: asked.length > 1 } })
      })
      await context.route('**/signal/*/offer', (route) => {
        asked.push('offer')
        return route.fulfill({
          status: 404,
          json: { error: 'Room not found or inactive' },
        })
      })
      const viewer = await context.newPage()
      await viewer.goto(link.url)
      await expect(
        viewer.getByText(`Closed room first ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: 30_000 })
      // The first snapshot named the room, and the viewer tried it twice.
      await expect.poll(() => asked, { timeout: 20_000 }).toContain('offer')
      await expect(viewer.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'relay',
      )
      await timeToShow(
        viewer,
        () => next(request),
        { from: `Closed room first ${tag}`, to: `Closed room second ${tag}` },
        LIVE_MS,
      )
      await expect(viewer.getByTestId('shared-screen-status')).toHaveCount(0)
      await context.close()
      await request.delete(`/api/shared-screens/${link.id}`)
    })

    test('a link made before short ones (a v1 channel, the PC’s room in it) keeps its form and still opens: directly, and through the relay', async ({
      request,
      browser,
    }) => {
      const tag = Date.now()
      const songId = await saveSong(request, [
        `Old link first ${tag}`,
        `Old link second ${tag}`,
      ])
      await present(request, songId)
      const link = await share(request, await firstScreenId(request))
      madeBeforeShortLinks(link.id)
      const listed = (await (await request.get('/api/shared-screens')).json())
        .data as Share[]
      const url = listed.find((one) => one.id === link.id)?.url ?? ''
      const channel = channelOf(url)
      expect(channel).toMatch(/^v1[\w-]{43}$/)
      // The PC sends it on its v1 channel from the next change on.
      await present(request, songId)
      // Its form, which web apps before short links open: the relay and the
      // PC's room too.
      const old = new URLSearchParams(new URL(url).hash.slice(1))
      expect(old.get('r')).toBe(SIGNALING_RELAY_URL)
      expect(old.get('p')).toBe(
        await sharedScreenRoom(SIGNALING_RELAY_URL, channel),
      )

      // Straight to the PC by the room in it, as before.
      const direct = await openViewer(browser, url, { direct: true })
      await expect(direct.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'direct',
        { timeout: 45_000 },
      )
      // Under a named church's address, as such a church's links were.
      const relayed = await openViewer(
        browser,
        `${publicApp.url}/betel-oradea/watch#${old}`,
      )
      for (const viewer of [direct, relayed]) {
        await expect(
          viewer.getByText(`Old link first ${tag}`, { exact: true }).last(),
        ).toBeVisible({ timeout: 30_000 })
      }
      await expect(relayed.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'relay',
      )
      await next(request)
      for (const viewer of [direct, relayed]) {
        await expect(
          viewer.getByText(`Old link second ${tag}`, { exact: true }).last(),
        ).toBeVisible({ timeout: LIVE_MS })
      }

      // Revoked, it ends both ways.
      await request.delete(`/api/shared-screens/${link.id}`)
      for (const viewer of [direct, relayed]) {
        await expect(viewer.getByTestId('shared-screen-notice')).toBeVisible({
          timeout: 10_000,
        })
        await viewer.context().close()
      }
    })

    test('a link that names no relay watches through the hub’s', async ({
      browser,
    }) => {
      const channel = `v2${'A'.repeat(22)}`
      const context = await browser.newContext()
      await context.route('https://hub.radiocrestin.ro/**', (route) =>
        route.abort(),
      )
      const viewer = await context.newPage()
      const asked = viewer.waitForRequest(
        `https://hub.radiocrestin.ro/api/shared-screens/${channel}/events`,
      )
      await viewer.goto(`${publicApp.url}/emanuel-arad/watch#c=${channel}`)
      await asked
      await expect(viewer.getByTestId('shared-screen-status')).toBeVisible()
      await context.close()
    })
  })
