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
  findSong,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * The church's live presentation state goes through the backend (T-3044):
 * with the church PC off, every browser runs the church's server itself,
 * and what one presents the others show within a moment, through the
 * backend's /live routes; the backend keeps it in the bucket, so a reload
 * keeps the slide. The PC, once on, holds the live state: it shows what
 * the browsers presented, and they move to it.
 */

// Chromium hides its host addresses behind mDNS names the PC's WebRTC peer
// can't resolve (pc-over-webrtc.spec.ts).
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const s3 = new FakeS3()
const service = new SyncService()
const publicApp = new PublicAppServer()
/** The church PC: a server of its own, so the spec can turn it off and on. */
const pc = new ExtraServer()
const pcEnv = () => ({
  CHURCH_HUB_SYNC_URL: service.url,
  CHURCH_HUB_BACKEND_URL: service.url,
  CHURCH_HUB_SIGNALING_URL: service.url,
  CHURCH_HUB_PUBLIC_APP_URL: publicApp.url,
})

interface LiveView {
  title: string | null
  slide: number | null
}

/** What a page's server shows: the song's title and its slide. */
async function liveView(page: Page): Promise<LiveView> {
  const state = (await pageApi(page, 'GET', '/api/presentation/state')).json
    ?.data as {
    temporaryContent: {
      type: string
      data: { title?: string; currentSlideIndex?: number }
    } | null
  } | null
  const content = state?.temporaryContent
  return {
    title: content?.data.title ?? null,
    slide: content?.data.currentSlideIndex ?? null,
  }
}

/**
 * Waits on `page` (polling inside it, as fast as its server answers) until
 * it shows `view`; resolves with the moment it did.
 */
function seenAt(page: Page, view: LiveView): Promise<number> {
  return page.evaluate(async ({ title, slide }) => {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      const response = await fetch(
        'http://church-pc.invalid/api/presentation/state',
      ).catch(() => null)
      const data = response?.ok ? (await response.json()).data : null
      const content = data?.temporaryContent?.data
      if (content?.title === title && content?.currentSlideIndex === slide) {
        return Date.now()
      }
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    throw new Error(`never showed ${title} #${slide}`)
  }, view)
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Moves the page's presentation one step. */
const navigate = (page: Page, direction: 'next' | 'prev') =>
  pageApi(page, 'POST', '/api/presentation/navigate-temporary', {
    direction,
    requestTimestamp: Date.now(),
  })

/**
 * The slides `page` shows over `ms` (polling its own server from inside
 * it), each change once, in order.
 */
function slidesShown(page: Page, ms: number): Promise<number[]> {
  return page.evaluate(async (ms) => {
    const shown: number[] = []
    const until = Date.now() + ms
    while (Date.now() < until) {
      const response = await fetch(
        'http://church-pc.invalid/api/presentation/state',
      ).catch(() => null)
      const data = response?.ok ? (await response.json()).data : null
      const slide = data?.temporaryContent?.data?.currentSlideIndex
      if (typeof slide === 'number' && shown.at(-1) !== slide) shown.push(slide)
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    return shown
  }, ms)
}

/** Only the PC serves music: a browser's own server answers 503. */
async function onThePc(page: Page): Promise<boolean> {
  return (await pageApi(page, 'GET', '/api/music/folders')).status === 200
}

/** The join link's church id and device token. */
function joinParts(joinUrl: string) {
  const params = new URLSearchParams(joinUrl.split('#')[1])
  return {
    churchId: (params.get('c') ?? '').slice(0, 16),
    token: params.get('t') ?? '',
  }
}

async function mintDevice(
  api: APIRequestContext,
  userId: number,
  name: string,
) {
  const device = await api.post('/api/sync/cloud/devices', {
    data: { userId, name },
  })
  expect(device.status()).toBe(201)
  return (await device.json()).data.joinUrl as string
}

test.describe
  .serial('The live presentation state between the church’s devices', () => {
    test.setTimeout(300_000)

    const stamp = Date.now()
    const songTitle = `E2E Live Song ${stamp}`
    const slides = ['First verse', 'Second verse', 'Third verse', 'Chorus']
    const links = { a: '', b: '', viewer: '' }
    const pages = {} as Record<'a' | 'b' | 'viewer', Page>
    const contexts: BrowserContext[] = []
    const latencies: number[] = []
    const startService = () =>
      service.start(s3.endpoint, {
        ALLOWED_ORIGINS: publicApp.url,
        SYNC_COMPACT_AFTER: '100000',
      })

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await startService()
      await publicApp.start()
    })

    test.afterAll(async () => {
      test.setTimeout(120_000)
      try {
        for (const context of contexts) await context.close()
        await pc.dispose()
      } finally {
        await publicApp.stop()
        await service.dispose()
        await s3.stop()
      }
    })

    test('the PC joins the cloud with remote access, mints three devices, then turns off', async () => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      const song = await api.post('/api/songs', {
        data: {
          title: songTitle,
          slides: slides.map((text, sortOrder) => ({
            content: `<p>${text}</p>`,
            sortOrder,
          })),
        },
      })
      expect(song.ok()).toBe(true)
      expect(
        (
          await api.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)
      expect(
        (await api.put('/api/remote-access', { data: { enabled: true } })).ok(),
      ).toBe(true)

      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as { id: number; isSuperAdmin: boolean }[]
      const admin = users.find((user) => user.isSuperAdmin)?.id as number
      const viewer = await api.post('/api/users', {
        data: {
          name: `E2E Live Viewer ${stamp}`,
          permissions: ['songs.view', 'control_room.view'],
        },
      })
      expect(viewer.ok()).toBe(true)
      const viewerId = (await viewer.json()).data.user.id
      links.a = await mintDevice(api, admin, 'E2E browser A')
      links.b = await mintDevice(api, admin, 'E2E browser B')
      links.viewer = await mintDevice(api, viewerId, 'E2E viewer')
      expect(new URLSearchParams(links.a.split('#')[1]).get('p')).toBeTruthy()

      await expect
        .poll(
          async () => {
            await api.post('/api/sync/now')
            return (await (await api.get('/api/sync/status')).json()).data
              .pendingCount
          },
          { timeout: 120_000, intervals: [500, 1000, 2000] },
        )
        .toBe(0)
      await api.dispose()
      await pc.stop()
    })

    test('with the PC off, what A presents B shows at once', async ({
      browser,
    }) => {
      for (const key of ['a', 'b', 'viewer'] as const) {
        const context = await browser.newContext({ ...devices['Pixel 7'] })
        contexts.push(context)
        pages[key] = await context.newPage()
        await pages[key].goto(links[key])
      }
      for (const page of Object.values(pages)) {
        await waitForApp(page)
        expect(await onThePc(page)).toBe(false)
      }
      // Each phone's library arrives behind its open app: measured once in.
      for (const page of Object.values(pages)) await waitForLibrary(page)
      const { a, b } = pages
      const songId = await findSong(a, songTitle)
      expect(songId).toBeTruthy()

      const present = async (
        action: () => Promise<unknown>,
        view: LiveView,
      ) => {
        const seen = seenAt(b, view)
        const start = Date.now()
        await action()
        latencies.push((await seen) - start)
      }
      await present(
        () =>
          pageApi(a, 'POST', '/api/presentation/temporary-song', {
            songId,
            slideIndex: 0,
          }),
        { title: songTitle, slide: 0 },
      )
      for (const slide of [1, 2, 3]) {
        await present(
          () =>
            pageApi(a, 'POST', '/api/presentation/navigate-temporary', {
              direction: 'next',
              requestTimestamp: Date.now(),
            }),
          { title: songTitle, slide },
        )
      }
      // biome-ignore lint/suspicious/noConsole: the measured latencies, for the report
      console.log(`[live-sync] A→B latencies (ms): ${latencies.join(', ')}`)
      // ~300 ms is the aim; a loaded CI machine gets slack.
      expect(Math.max(...latencies)).toBeLessThan(2000)
      // The words on B's screens are A's, its ids B's own.
      const onB = (await pageApi(b, 'GET', '/api/presentation/state')).json
        ?.data as { temporaryContent: { data: { songId: number } } }
      expect(onB.temporaryContent.data.songId).toBe(
        await findSong(b, songTitle),
      )
    })

    test('B reloads and keeps the slide', async () => {
      const { b } = pages
      await b.reload()
      await waitForApp(b)
      expect(await liveView(b)).toEqual({ title: songTitle, slide: 3 })
    })

    test('B reloads and presents at once: the backend’s older slide never comes over it', async () => {
      const { a, b } = pages
      const [, context] = contexts as [BrowserContext, BrowserContext]
      // The backend slow to answer B: its stream's hello (the slide before)
      // comes while B's own new slide is still on its way.
      const live = (url: URL) => url.pathname.startsWith('/live/churches/')
      await context.route(live, async (route) => {
        const isStream = route.request().url().includes('/stream')
        const isPut = route.request().method() === 'PUT'
        if (isStream || isPut) await sleep(isStream ? 3000 : 5000)
        await route.continue().catch(() => {})
      })
      try {
        await b.reload()
        await waitForApp(b)
        const watching = slidesShown(b, 7000)
        expect((await navigate(b, 'prev')).status).toBe(200)
        const shown = await watching
        expect(shown.slice(shown.indexOf(2))).toEqual([2])
        await expect
          .poll(() => liveView(a))
          .toEqual({ title: songTitle, slide: 2 })
      } finally {
        await context.unroute(live)
      }
      expect((await navigate(b, 'next')).status).toBe(200)
      await expect
        .poll(() => liveView(a), { timeout: 15_000 })
        .toEqual({ title: songTitle, slide: 3 })
    })

    test('a viewer follows, but can’t change the slide', async ({
      request,
    }) => {
      const { viewer } = pages
      await expect
        .poll(() => liveView(viewer))
        .toEqual({ title: songTitle, slide: 3 })
      const refused = await pageApi(
        viewer,
        'POST',
        '/api/presentation/navigate-temporary',
        { direction: 'prev', requestTimestamp: Date.now() },
      )
      expect(refused.status).toBe(403)
      // The backend refuses its token too.
      const { churchId, token } = joinParts(links.viewer)
      const direct = await request.put(
        `${service.url}/live/churches/${churchId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          data: { id: 'e2e-viewer-write', state: { v: 1 } },
        },
      )
      expect(direct.status()).toBe(403)
    })

    test('the PC comes on, keeps the slide, and the browsers move to it', async ({
      request,
    }) => {
      await pc.start(pcEnv())
      const api = await pc.adminRequest()
      await expect
        .poll(
          async () => {
            const state = (
              await (await api.get('/api/presentation/state')).json()
            ).data
            return [
              state.temporaryContent?.data.title,
              state.temporaryContent?.data.currentSlideIndex,
            ]
          },
          { timeout: 60_000 },
        )
        .toEqual([songTitle, 3])

      // The PC holds the live state: a browser's own write is refused…
      const { churchId, token } = joinParts(links.b)
      const direct = await request.put(
        `${service.url}/live/churches/${churchId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          data: {
            id: 'e2e-browser-write',
            state: {
              v: 1,
              isPresenting: false,
              isHidden: false,
              temporaryContent: null,
              slideHighlights: [],
              currentSongSlide: null,
              lastSongSlide: null,
              refs: {},
            },
          },
        },
      )
      expect(direct.status()).toBe(409)
      expect((await direct.json()).code).toBe('pc_live')

      // …and the browsers start again on the PC, on the same slide.
      for (const page of [pages.a, pages.b]) {
        await expect.poll(() => onThePc(page), { timeout: 120_000 }).toBe(true)
        await expect
          .poll(() => liveView(page))
          .toEqual({
            title: songTitle,
            slide: 3,
          })
      }
      await api.dispose()
    })

    test('the PC off again, a browser presents again', async () => {
      await pc.stop()
      const { a, b } = pages
      for (const page of [a, b]) {
        await expect.poll(() => onThePc(page), { timeout: 150_000 }).toBe(false)
        await waitForApp(page)
      }
      const seen = seenAt(b, { title: songTitle, slide: 2 })
      expect(
        (
          await pageApi(a, 'POST', '/api/presentation/navigate-temporary', {
            direction: 'prev',
            requestTimestamp: Date.now(),
          })
        ).status,
      ).toBe(200)
      await seen
    })

    test('the backend starts again without its newest states, and B follows A on', async () => {
      // A restart can lose the states of its last moments: its seq starts lower.
      await service.dispose()
      for (const key of [...s3.objects.keys()]) {
        if (key.includes('/live/')) s3.objects.delete(key)
      }
      await startService()
      const { a, b } = pages
      expect(
        (
          await pageApi(a, 'POST', '/api/presentation/navigate-temporary', {
            direction: 'next',
            requestTimestamp: Date.now(),
          })
        ).status,
      ).toBe(200)
      await expect
        .poll(() => liveView(b), { timeout: 60_000 })
        .toEqual({ title: songTitle, slide: 3 })
    })
  })
