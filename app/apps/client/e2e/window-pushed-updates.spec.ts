import fs from 'node:fs'
import {
  type APIRequestContext,
  expect,
  type Page,
  type Request,
  test,
  type WebSocketRoute,
} from '@playwright/test'

import {
  MEDIA_API,
  uploadMedia,
  WEBM_FIXTURE,
} from './helpers/background-media'

/**
 * App windows get pushed updates instead of polling (CH-262). While the
 * socket is open a window reads nothing over HTTP; while it is down it
 * polls, and once it is back it reads what it missed once and stops. Going
 * live never reloads the whole alphabetical library, and the phone's
 * preview shows a still of a video background instead of playing it.
 */

/**
 * Longer than the 10 s between two reads of what is live and its highlights,
 * when polled. The slower polls (backend 15 s, OBS scenes 30 s,
 * notifications 60 s) show here only when one falls due.
 */
const QUIET_MS = 12_000
const PHONE = { width: 390, height: 844 }
// Below lg, where the song page shows its compact stage (a phone shows only
// the slides).
const TABLET = { width: 820, height: 1180 }

async function createSong(request: APIRequestContext, title: string) {
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: [0, 1].map((sortOrder) => ({
        content: `<p>${title} strofa ${sortOrder}</p>`,
        sortOrder,
      })),
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

async function goLive(request: APIRequestContext, songId: number) {
  const response = await request.post('/api/presentation/temporary-song', {
    data: { songId },
  })
  expect(response.ok()).toBe(true)
}

/** Counts the page's requests whose path matches, from now on. */
function countRequests(page: Page, path: RegExp) {
  const listener = (request: Request) => {
    const url = new URL(request.url())
    if (!path.test(`${url.pathname}${url.search}`)) return
    counted.seen.push(url.pathname)
    counted.lastAt = Date.now()
  }
  const counted = {
    seen: [] as string[],
    /** When the last one was sent. */
    lastAt: Date.now(),
    stop: () => page.off('request', listener),
  }
  page.on('request', listener)
  return counted
}

const POLLED =
  /^\/api\/(presentation\/(state|highlights)|livestream\/obs\/scenes|backend\/status|notifications)/

test.describe('Windows get pushed updates', () => {
  let screenId: number
  let songId: number

  test.beforeEach(async ({ request }) => {
    const created = await request.post('/api/screens', {
      data: { name: `E2E Pushed ${Date.now()}`, type: 'primary' },
    })
    expect(created.ok()).toBe(true)
    screenId = (await created.json()).data.id
    songId = await createSong(request, `Cantare Impinsa ${Date.now()}`)
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
    await request.delete(`/api/screens/${screenId}`).catch(() => {})
  })

  test('a projector polls only while its socket is down, and catches up once it is back', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    let down = false
    let opened = 0
    let current: WebSocketRoute | null = null
    await page.routeWebSocket('**/ws', (ws) => {
      if (down) {
        void ws.close({ code: 1011, reason: 'E2E: server away' })
        return
      }
      opened++
      current = ws
      ws.connectToServer()
    })

    await page.goto(`/screen/${screenId}`)
    await expect.poll(() => opened).toBe(1)
    await page.waitForLoadState('networkidle')

    // Open socket: nothing is polled.
    const whileOpen = countRequests(page, POLLED)
    await page.waitForTimeout(QUIET_MS)
    whileOpen.stop()
    expect(whileOpen.seen, 'requests while the socket is open').toEqual([])

    // Socket down: the state is polled, so going live still shows.
    down = true
    const highlightsAfterGap = countRequests(
      page,
      /^\/api\/presentation\/highlights/,
    )
    await current!.close({ code: 1011, reason: 'E2E: server away' })
    const marker = (await (await request.get(`/api/songs/${songId}`)).json())
      .data.title as string
    await goLive(request, songId)
    await expect(
      page.getByText(`${marker} strofa 0`).filter({ visible: true }),
    ).toBeVisible({
      timeout: 20_000,
    })

    // Back: one reconnect (the back-off waits 10 s at most), the missed
    // highlights read once, then quiet again.
    highlightsAfterGap.seen.length = 0
    const catchUp = countRequests(page, POLLED)
    down = false
    await expect.poll(() => opened, { timeout: 20_000 }).toBe(2)
    await expect.poll(() => highlightsAfterGap.seen.length).toBeGreaterThan(0)
    highlightsAfterGap.stop()
    // What it missed is read in a burst, the highlights first: quiet starts
    // once a second passed with no read. A poll still shows: it comes again
    // within QUIET_MS.
    await expect
      .poll(() => Date.now() - catchUp.lastAt, { intervals: [100] })
      .toBeGreaterThan(1000)
    catchUp.stop()
    const afterReconnect = countRequests(page, POLLED)
    await page.waitForTimeout(QUIET_MS)
    afterReconnect.stop()
    expect(afterReconnect.seen, 'requests once it is back').toEqual([])
  })

  test('hiding the slide clears its highlights on a projector that polls nothing', async ({
    page,
    request,
  }) => {
    const title = (await (await request.get(`/api/songs/${songId}`)).json())
      .data.title as string
    await goLive(request, songId)
    await page.goto(`/screen/${screenId}`)
    const underlined = page.locator('u:visible')
    const start = title.length + 1
    await request.put('/api/presentation/highlights', {
      data: {
        ranges: [
          { id: 'u', start, end: start + 'strofa'.length, underline: true },
        ],
      },
    })
    await expect(underlined).toHaveText('strofa')

    // Hide clears the highlights on the server with no message of its own.
    expect((await request.post('/api/presentation/clear')).ok()).toBe(true)
    expect((await request.post('/api/presentation/show')).ok()).toBe(true)
    await expect(
      page.getByText(`${title} strofa 0`).filter({ visible: true }),
    ).toBeVisible()
    await expect(underlined).toHaveCount(0)
  })

  test('going live never reloads the alphabetical library, and an edit lands in it in place', async ({
    page,
    request,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('songList.sortBy', 'title')
      localStorage.removeItem('church-hub-last-visited')
    })
    await page.goto('/songs')
    await expect(page.getByTestId('alphabet-index')).toBeVisible({
      timeout: 15_000,
    })
    await page.waitForLoadState('networkidle')

    const library = countRequests(page, /^\/api\/songs\?.*limit=100000/)
    await goLive(request, songId)
    // Nothing may be asked: longer than a reload would take to start.
    await page.waitForTimeout(3000)
    expect(library.seen, 'library reloads after going live').toEqual([])

    const renamed = `Aaa Impinsa ${Date.now()}`
    const saved = await request.post('/api/songs', {
      data: { id: songId, title: renamed },
    })
    expect(saved.ok()).toBe(true)
    await expect(page.getByText(renamed).first()).toBeVisible()
    library.stop()
    expect(library.seen, 'library reloads after an edit').toEqual([])
  })

  test('a compact stage shows a still of a video background, never a player, and a phone plays none', async ({
    page,
    request,
  }) => {
    const media = await uploadMedia(
      request,
      fs.readFileSync(WEBM_FIXTURE),
      'video/webm',
      'phone-preview-still.webm',
    )
    const { data: song } = await (
      await request.get(`/api/songs/${songId}`)
    ).json()
    const saved = await request.post('/api/songs', {
      data: {
        id: songId,
        title: song.title,
        background: {
          type: 'video',
          videoUrl: media.url,
          color: '#000000',
          opacity: 1,
        },
      },
    })
    expect(saved.ok()).toBe(true)
    try {
      await goLive(request, songId)
      await page.setViewportSize(TABLET)
      await page.goto(`/songs/${songId}`)
      const stage = page.getByTestId('song-phone-stage')
      const still = stage.getByTestId('screen-background-video-still')
      await expect(still.first()).toHaveAttribute('data-ready', 'true', {
        timeout: 15_000,
      })
      await expect(stage.locator('video')).toHaveCount(0)

      await page.setViewportSize(PHONE)
      await expect(page.getByTestId('song-phone-slides')).toBeVisible()
      await expect(page.locator('video')).toHaveCount(0)
    } finally {
      await request.post('/api/presentation/clear-temporary')
      await request.delete(`/api/songs/${songId}`)
      await request.delete(`${MEDIA_API}/${media.id}`)
    }
  })
})
