import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import {
  makeJpeg,
  readCanvasCenter,
  setSharerColor,
  sharerControls,
  startFrameFeed,
  startShare,
  startSharer,
  stopShare,
  stopSharer,
} from './helpers/screenShare'
import {
  directViewer,
  type LoadViewer,
  relayOnly,
  sharedScreenRoom,
  type VideoProbe,
} from './helpers/shared-screen-viewers'
import { startSignalingRelay } from './helpers/signaling-relay'
import { SERVER_BASE_URL, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * A shared screen's viewer (/watch) gets the screen's live screen share
 * too: straight from the church PC, over a second data channel of its
 * direct WebRTC connection, the same H.264 stream the church's browser
 * screens get (JPEG frames when the sharer has no H.264), decoded on the
 * viewer's canvas. Through the relay none comes: the viewer keeps the slide
 * and says why. The PC streams to a few viewers at once, and a revoked
 * link stops the video at once.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve; a real viewer connects by its real address.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

/** The PC streams the share's video to this many viewers at once (directVideo). */
const MAX_VIDEO_VIEWERS = 3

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

async function presentSong(request: APIRequestContext, line: string) {
  const res = await request.post('/api/songs', {
    data: {
      title: `E2E Shared Video ${Date.now()} ${Math.random()}`,
      slides: [{ content: `<p>${line}</p>`, sortOrder: 0 }],
    },
  })
  const songId = (await res.json()).data.id as number
  const shown = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  expect(shown.ok()).toBe(true)
}

async function shareScreen(request: APIRequestContext): Promise<Share> {
  const res = await request.post('/api/shared-screens', {
    data: {
      screenId: await firstScreenId(request),
      expiresInHours: 3,
      followHidden: true,
    },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data
}

/**
 * A viewer page of `url`: it watches the PC directly once it can, or with
 * `relay`, through the relay only (relayOnly).
 */
async function openViewer(
  browser: Browser,
  url: string,
  { relay = false } = {},
) {
  const context = await browser.newContext()
  if (relay) await relayOnly(context)
  const page = await context.newPage()
  await page.goto(url)
  return page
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

/** H.264 viewers the sharer was last told of. */
async function videoViewers(page: Page) {
  const told = (await sharerControls(page)).filter((c) => c.type === 'viewers')
  return told.at(-1)?.video ?? 0
}

test.describe
  .serial('A shared screen viewer gets the screen share', () => {
    test.setTimeout(240_000)

    test.beforeAll(async () => {
      test.setTimeout(400_000)
      stopRelay = await startSignalingRelay(
        SIGNALING_RELAY_URL,
        `${SERVER_BASE_URL},${publicApp.url}`,
      )
      await publicApp.start()
    })

    test.afterEach(async ({ page, request }) => {
      await stopSharer(page).catch(() => undefined)
      await stopShare(request).catch(() => undefined)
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

    test('a direct viewer plays the H.264 share live; the share ending brings the slides back; a revoke stops it', async ({
      page,
      request,
      browser,
    }) => {
      // The sharer's page: no operator UI, so no screen of its own watches.
      await page.goto('/api/presentation/state')
      test.skip(!(await hasH264(page)), 'this browser build has no H.264')
      const tag = Date.now()
      await presentSong(request, `Before the share ${tag}`)
      const link = await shareScreen(request)
      const viewer = await openViewer(browser, link.url)
      await expect(viewer.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'direct',
        { timeout: 45_000 },
      )
      await expect(
        viewer.getByText(`Before the share ${tag}`, { exact: true }).last(),
      ).toBeVisible()

      await startSharer(page, await startShare(request), '#10c010')
      const share = viewer.getByTestId('screen-share-view')
      await expect(share).toBeVisible({ timeout: 20_000 })
      await expect
        .poll(() => readCanvasCenter(viewer), { timeout: 15_000 })
        .toEqual(expect.objectContaining({ isGreen: true }))
      // Live, not one still: what the sharer shows next reaches it too.
      await setSharerColor(page, '#1010e0')
      await expect
        .poll(() => readCanvasCenter(viewer), { timeout: 10_000 })
        .toEqual(expect.objectContaining({ isBlue: true }))
      await expect.poll(() => videoViewers(page)).toBe(1)
      await expect(
        viewer.getByTestId('shared-screen-video-notice'),
      ).toHaveCount(0)

      // The share ends: the viewer lets the video go and follows the slides.
      await stopShare(request)
      await expect(share).toHaveCount(0, { timeout: 10_000 })
      await presentSong(request, `After the share ${tag}`)
      await expect(
        viewer.getByText(`After the share ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: 10_000 })

      // Shared again, then the link revoked: the video stops with it.
      await stopSharer(page)
      await startSharer(page, await startShare(request), '#10c010')
      await expect
        .poll(() => readCanvasCenter(viewer), { timeout: 20_000 })
        .toEqual(expect.objectContaining({ isGreen: true }))
      await expect.poll(() => videoViewers(page)).toBe(1)
      await request.delete(`/api/shared-screens/${link.id}`)
      await expect(viewer.getByTestId('shared-screen-notice')).toBeVisible({
        timeout: 10_000,
      })
      await expect(share).toHaveCount(0)
      await expect.poll(() => videoViewers(page), { timeout: 5000 }).toBe(0)
      await viewer.context().close()
    })

    test("a browser operator's JPEG share reaches a direct viewer as JPEG frames", async ({
      page,
      request,
      browser,
    }) => {
      await page.goto('/api/presentation/state')
      const link = await shareScreen(request)
      const viewer = await openViewer(browser, link.url)
      await expect(viewer.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'direct',
        { timeout: 45_000 },
      )
      const feed = startFrameFeed(
        request,
        await startShare(request),
        await makeJpeg(page, '#e01010'),
      )
      try {
        await expect(viewer.getByTestId('screen-share-view')).toBeVisible({
          timeout: 20_000,
        })
        await expect
          .poll(() => readCanvasCenter(viewer), { timeout: 15_000 })
          .toEqual(expect.objectContaining({ isRed: true }))
      } finally {
        feed.stop()
        await viewer.context().close()
        await request.delete(`/api/shared-screens/${link.id}`)
      }
    })

    test('through the relay the viewer keeps the slide and says why the video is missing', async ({
      page,
      request,
      browser,
    }) => {
      await page.goto('/api/presentation/state')
      const tag = Date.now()
      await presentSong(request, `Relay slide ${tag}`)
      const link = await shareScreen(request)
      const viewer = await openViewer(browser, link.url, { relay: true })
      await expect(
        viewer.getByText(`Relay slide ${tag}`, { exact: true }).last(),
      ).toBeVisible({ timeout: 30_000 })
      const feed = startFrameFeed(
        request,
        await startShare(request),
        await makeJpeg(page, '#e01010'),
      )
      try {
        const notice = viewer.getByTestId('shared-screen-video-notice')
        await expect(notice).toHaveAttribute('data-block', 'notDirect', {
          timeout: 15_000,
        })
        await expect(notice).toContainText(
          'connects directly to the church computer',
        )
        await expect(
          viewer.getByText(`Relay slide ${tag}`, { exact: true }).last(),
        ).toBeVisible()
        await expect(viewer.getByTestId('screen-share-view')).toBeHidden()
      } finally {
        feed.stop()
        await viewer.context().close()
        await request.delete(`/api/shared-screens/${link.id}`)
      }
    })

    /** A share by the H.264 sharer on `page`, on the screens; the PC's room. */
    async function h264ShareWithLink(page: Page, request: APIRequestContext) {
      await page.goto('/api/presentation/state')
      test.skip(!(await hasH264(page)), 'this browser build has no H.264')
      const link = await shareScreen(request)
      const fragment = new URLSearchParams(link.url.split('#')[1])
      await startSharer(page, await startShare(request), '#10c010')
      await expect
        .poll(
          async () =>
            (await (await request.get('/api/presentation/state')).json()).data
              ?.temporaryContent?.type,
        )
        .toBe('screen_share')
      const channel = fragment.get('c') as string
      return {
        link,
        channel,
        room: await sharedScreenRoom(SIGNALING_RELAY_URL, channel),
      }
    }

    /** A direct viewer that already gets the snapshots. */
    async function watchingViewer(room: string, channel: string) {
      const viewer = await directViewer(SIGNALING_RELAY_URL, room, channel)
      await expect.poll(() => viewer.arrivals.size).toBeGreaterThan(0)
      return viewer
    }

    test(`the PC streams the video to ${MAX_VIDEO_VIEWERS} viewers at once, one channel each, and to none once the screens stop showing it`, async ({
      page,
      request,
    }) => {
      const { link, channel, room } = await h264ShareWithLink(page, request)
      const viewers: LoadViewer[] = []
      try {
        for (let i = 0; i <= MAX_VIDEO_VIEWERS; i++) {
          viewers.push(await watchingViewer(room, channel))
        }
        const probes: VideoProbe[] = []
        for (const viewer of viewers) {
          const probe = await viewer.openVideo()
          await expect.poll(() => probe.controls().length).toBeGreaterThan(0)
          probes.push(probe)
          // A second channel from the same viewer is refused: one slot each.
          if (viewer === viewers[0]) {
            const extra = await viewer.openVideo()
            await expect.poll(() => extra.closed()).toBe(true)
            expect(extra.controls()).toEqual([])
            await expect.poll(() => videoViewers(page)).toBe(1)
          }
        }
        expect(probes.map((probe) => probe.controls()[0])).toEqual([
          ...Array(MAX_VIDEO_VIEWERS).fill('source'),
          'full',
        ])
        await expect.poll(() => videoViewers(page)).toBe(MAX_VIDEO_VIEWERS)
        // The ones let in get the frames.
        await expect
          .poll(() => probes[0].bytes(), { timeout: 10_000 })
          .toBeGreaterThan(1000)

        // Taken off the screens, the share stops reaching the viewers too,
        // and every slot is free again.
        await request.post('/api/presentation/clear-temporary')
        for (const probe of probes.slice(0, MAX_VIDEO_VIEWERS)) {
          await expect.poll(() => probe.controls()).toContain('off')
          await expect.poll(() => probe.closed()).toBe(true)
        }
        await expect.poll(() => videoViewers(page)).toBe(0)
      } finally {
        for (const viewer of viewers) viewer.close()
        await request.delete(`/api/shared-screens/${link.id}`)
      }
    })

    test("a viewer's video ends with its link, and with its snapshots' channel", async ({
      page,
      request,
    }) => {
      const { link, channel, room } = await h264ShareWithLink(page, request)
      const revoked = await watchingViewer(room, channel)
      const leaving = await watchingViewer(room, channel)
      try {
        const probes = [await revoked.openVideo(), await leaving.openVideo()]
        for (const probe of probes) {
          await expect.poll(() => probe.bytes()).toBeGreaterThan(1000)
        }
        await expect.poll(() => videoViewers(page)).toBe(2)

        // A viewer that drops its snapshots' channel keeps no video.
        leaving.closeMain()
        await expect
          .poll(() => probes[1].closed(), { timeout: 5000 })
          .toBe(true)
        await expect.poll(() => videoViewers(page)).toBe(1)

        // The link revoked: the video stops within seconds, no frame after.
        await request.delete(`/api/shared-screens/${link.id}`)
        await expect
          .poll(() => probes[0].closed(), { timeout: 5000 })
          .toBe(true)
        await expect.poll(() => videoViewers(page)).toBe(0)
        const bytes = probes.map((probe) => probe.bytes())
        await page.waitForTimeout(2000)
        expect(probes.map((probe) => probe.bytes())).toEqual(bytes)
      } finally {
        revoked.close()
        leaving.close()
      }
    })
  })
