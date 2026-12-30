import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { escapeRegExp } from './helpers/escape-reg-exp'
import { heldBy } from './helpers/held-by'
import { holdTimers } from './helpers/hold-timers'
import { PublicAppServer } from './helpers/public-app'
import {
  makeJpeg,
  readCanvasCenter,
  startFrameFeed,
  startShare,
  startSharer,
  stopShare,
  stopSharer,
} from './helpers/screenShare'
import { relayOnly } from './helpers/shared-screen-viewers'
import { startSignalingRelay } from './helpers/signaling-relay'
import { SERVER_BASE_URL, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * Shared screens (T-3028): a link anyone watches one of the church's
 * screens live with, in the public web app. The PC sends small snapshots
 * and the content they point at once, by hash, to the relay, which fans
 * them out; a viewer draws the screen itself, as the projector does. A
 * slide change reaches it quickly; a revoke ends it within seconds; and a
 * viewer can control nothing. The link is short (`/watch#c=v2…`): a viewer
 * near the church reads the PC's room from the first snapshot and watches
 * the PC directly, the screen share included.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve; a real viewer connects by its real address.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** A slide change reaches a viewer within this, through the relay. */
const LIVE_MS = 3000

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

/** Whether `page`'s browser can encode (and so decode) the H.264 stream. */
function hasH264(page: Page) {
  return page.evaluate(
    async () =>
      'VideoEncoder' in window &&
      (
        await VideoEncoder.isConfigSupported({
          codec: 'avc1.42001f',
          width: 640,
          height: 360,
        })
      ).supported === true,
  )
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

    test('back to the slide before while it still fades out: nothing of it is left on the link', async ({
      request,
      browser,
    }) => {
      const songId = await saveSong(request, [`Quick line ${Date.now()}`])
      const song = () => present(request, songId)
      const verse = () =>
        request.post('/api/presentation/temporary-bible', {
          data: {
            verseId: 9138,
            reference: 'Ioan 3:16',
            text: 'Fiindcă atât de mult a iubit Dumnezeu lumea',
            translationAbbreviation: 'VDC',
            bookName: 'Ioan',
            translationId: 1,
            bookId: 43,
            bookCode: 'JHN',
            chapter: 3,
            currentVerseIndex: 15,
          },
        })
      const stop = () => request.post('/api/presentation/stop')

      expect((await stop()).ok()).toBe(true)
      const { url } = await share(request, await firstScreenId(request))
      const context = await browser.newContext()
      await relayOnly(context)
      const viewer = await context.newPage()
      const timers = await holdTimers(viewer)
      await viewer.goto(url)
      const root = '[data-testid="shared-screen-stage"]'
      const layer = (type: string, side: string) =>
        viewer.locator(`${root} [data-slide-layer^="${type}"]${side}`)
      const [leaving, coming] = ['[aria-hidden]', ':not([aria-hidden])']

      // What each slide holds on a link where no other was shown before.
      const alone = async (type: string) => {
        await viewer.reload()
        await expect(layer(type, coming)).toBeAttached({ timeout: 30_000 })
        let before: string[] | undefined
        await expect(async () => {
          const now = await heldBy(viewer, root)
          const still = JSON.stringify(now) === JSON.stringify(before)
          before = now
          expect(still && now.length > 0).toBe(true)
        }).toPass()
        return before as string[]
      }
      const nothing = await alone('empty')
      expect(nothing).toContain('the clock')
      expect((await song()).ok()).toBe(true)
      const songAlone = await alone('song')
      expect(songAlone).not.toEqual(nothing)

      // The end of the song's fade is held until the song is back.
      await timers.hold(100)
      expect((await verse()).ok()).toBe(true)
      await expect(layer('song', leaving)).toBeAttached()
      await expect(layer('bible', coming)).toBeAttached()
      expect((await song()).ok()).toBe(true)
      await expect(layer('song', coming)).toBeAttached()
      await timers.release()
      await expect.poll(() => heldBy(viewer, root)).toEqual(songAlone)

      expect((await stop()).ok()).toBe(true)
      await expect.poll(() => heldBy(viewer, root)).toEqual(nothing)
      await context.close()
    })

    test('made in Settings › Screens, watched through the relay, which takes nothing from the viewer, deleted from Shared links', async ({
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

      await next(request)
      await expectSlideChanged(
        viewer,
        { from: `First line ${tag}`, to: `Second line ${tag}` },
        LIVE_MS,
      )

      // The viewer can only watch: the relay takes nothing from it, and its
      // page's own address for the church server answers no control.
      const channel = channelOf(url)
      const statuses = await viewer.evaluate(
        async ({ relay, channel }) => {
          const call = async (path: string, method: string, body?: string) =>
            (await fetch(`${relay}${path}`, { method, body })).status
          return [
            await call(`/shared-screens/${channel}/snapshot`, 'PUT', '{}'),
            await call(`/shared-screens/${channel}`, 'DELETE'),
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

      await row.getByTestId('share-screen-link-delete').click()
      await row.getByTestId('share-screen-link-delete-confirm').click()
      await expect(viewer.getByTestId('shared-screen-notice')).toHaveAttribute(
        'data-notice',
        'revokedHint',
      )
      await expect(viewer.getByText('This link no longer works')).toBeVisible()
      // Opened again, it stays revoked.
      await viewer.reload()
      await expect(viewer.getByTestId('shared-screen-notice')).toBeVisible({
        timeout: 15_000,
      })
      await viewer.context().close()
    })

    test('near the church a viewer watches the PC directly, over WebRTC, the screen share included; a revoke ends both', async ({
      page,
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
      await next(request)
      await expectSlideChanged(
        viewer,
        { from: `Direct first ${tag}`, to: `Direct second ${tag}` },
        LIVE_MS,
      )

      // The screen share comes over the same connection: the desktop's H.264
      // where this browser encodes it, a browser operator's JPEG frames else.
      await page.goto('/api/presentation/state')
      const shareToken = await startShare(request)
      const feed = (await hasH264(page))
        ? await startSharer(page, shareToken, '#10c010').then(() => ({
            stop: () => stopSharer(page),
          }))
        : startFrameFeed(request, shareToken, await makeJpeg(page, '#10c010'))
      try {
        const video = viewer.getByTestId('screen-share-view')
        await expect(video).toBeVisible({ timeout: 20_000 })
        await expect
          .poll(() => readCanvasCenter(viewer), { timeout: 15_000 })
          .toEqual(expect.objectContaining({ isGreen: true }))

        // Revoked, it ends on the direct connection, video and all.
        await request.delete(`/api/shared-screens/${link.id}`)
        await expect(viewer.getByTestId('shared-screen-notice')).toBeVisible()
        await expect(video).toHaveCount(0)
      } finally {
        await feed.stop()
        await stopShare(request)
        await viewer.context().close()
      }
    })
  })
