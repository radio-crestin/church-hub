import {
  type BrowserContext,
  expect,
  type Frame,
  type Page,
  test,
} from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import {
  LIBRARY_TEST_TIMEOUT_MS,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'

/**
 * A guest's and the demo's app opens before its whole library is in
 * (worker/fillSongLibrary.ts): the browser server starts on the songs its
 * first screens show (a songs list's first page, the demo's songs), then
 * streams in every other song, seeded and indexed for search as it
 * arrives, and the Bible after it. The later songs are held back here, so
 * what shows before they arrive is certain. They are asked for only once
 * the app's page is on screen, so on a slow link they never hold its code;
 * the demo tells its landing page it is ready only once its song is on
 * screen, its first slide live.
 */

const publicApp = new PublicAppServer()

const DEMO_SONG = 'Cât de mare ești Isus'
const FIRST_SLIDE = 'Cât de mare ești Isus, cât ești Tu de frumos!'
/** A song near the end of the library by title: only in the later songs. */
const LATE_SONG = 'Zidul casei mele'

const LANDING_PATH = '/e2e-staged-landing'
const LANDING_HTML = `<!doctype html><html><body style="margin:0">
<iframe id="demo" src="/demo?lang=en&theme=light" width="1440" height="900"
  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"></iframe>
</body></html>`

/** True once the app's page is on screen, its loading page gone. */
async function appOnScreen(where: Page | Frame | null | undefined) {
  return Boolean(
    await where?.evaluate(() => !document.getElementById('loading-screen')),
  )
}

/**
 * Holds the later songs' download until `release` is called; `askedOnScreen`
 * records, for each time they were asked for, whether the app's page was
 * on screen by then (`onScreen`).
 */
async function holdLaterSongs(
  context: BrowserContext,
  onScreen: () => Promise<boolean>,
) {
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  const askedOnScreen: boolean[] = []
  await context.route('**/default-songs.later.ndjson*', async (route) => {
    askedOnScreen.push(await onScreen())
    await released
    await route.continue()
  })
  return { release, askedOnScreen }
}

/**
 * An init script. The landing page records the messages it hears (`heard`)
 * and what the demo's frame shows the moment it says it is ready
 * (`atReady`); the demo, each line its loading page said (`said`).
 */
function recordFrameAtReady(expected: { title: string; slide: string }) {
  if (window.top !== window) {
    const said: string[] = []
    Object.assign(window, { said })
    new MutationObserver(() => {
      const line = document.getElementById('loading-message')?.textContent
      if (line && said.at(-1) !== line) said.push(line)
    }).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    })
    return
  }
  const heard: string[] = []
  Object.assign(window, { heard })
  window.addEventListener('message', (event) => {
    if (typeof event.data?.type !== 'string') return
    heard.push(event.data.type)
    if (event.data.type !== 'church-hub-demo:ready') return
    const frame = document.querySelector<HTMLIFrameElement>('#demo')
    const shown = frame?.contentDocument
    const app = shown?.getElementById('app')
    const preview = shown?.querySelector<HTMLElement>(
      '[data-testid="live-preview"]',
    )
    Object.assign(window, {
      atReady: {
        loadingPage: Boolean(shown?.getElementById('loading-screen')),
        title: Boolean(app?.innerText.includes(expected.title)),
        slide: Boolean(preview?.innerText.includes(expected.slide)),
        waits:
          app?.querySelectorAll('main .animate-spin, [data-app-pending]')
            .length ?? -1,
      },
    })
  })
}

async function songTitles(page: Page | Frame, query: string) {
  const answer = await pageApi(
    page,
    'GET',
    `/api/songs/search?q=${encodeURIComponent(query)}`,
  )
  return ((answer.json?.data ?? []) as { title: string }[]).map((s) => s.title)
}

async function libraryLoading(page: Page | Frame) {
  return (await pageApi(page, 'GET', '/api/sync/library-loading')).json?.data
}

test.describe
  .serial('A guest’s or the demo’s app opens before its whole library', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('the framed demo is ready on its first songs, and search covers the whole library once the visitor reaches for it', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1500, height: 950 },
      })
      const page = await context.newPage()
      const { release, askedOnScreen } = await holdLaterSongs(context, () =>
        appOnScreen(page.frame({ url: (url) => url.pathname === '/demo' })),
      )
      // The demo has no account: it never calls the backend's member routes.
      const memberCalls: string[] = []
      context.on('request', (request) => {
        if (new URL(request.url()).pathname.includes('/sync/member')) {
          memberCalls.push(request.url())
        }
      })
      await page.route(`${publicApp.url}${LANDING_PATH}`, (route) =>
        route.fulfill({ contentType: 'text/html', body: LANDING_HTML }),
      )
      await page.addInitScript(recordFrameAtReady, {
        title: DEMO_SONG,
        slide: FIRST_SLIDE,
      })
      await page.goto(`${publicApp.url}${LANDING_PATH}`)
      await expect
        .poll(
          () =>
            page.evaluate(
              () => (window as unknown as { heard: string[] }).heard,
            ),
          { timeout: 60_000 },
        )
        .toContain('church-hub-demo:ready')
      const demo = page.frame({ url: (url) => url.pathname === '/demo' })
      if (!demo) throw new Error('no /demo frame')

      // Ready once its page is on screen: the loading page gone, the song
      // open with its first slide live, no wait of the app's own showing.
      expect(
        await page.evaluate(
          () => (window as unknown as { atReady: unknown }).atReady,
        ),
      ).toEqual({
        loadingPage: false,
        title: true,
        slide: true,
        waits: 0,
      })
      // Its loading page said what it did; it never saved, in memory only.
      const said = await demo.evaluate(
        () => (window as unknown as { said: string[] }).said,
      )
      expect(said.length).toBeGreaterThan(0)
      expect(said.join('|')).not.toMatch(/Saving to this device/)
      // Ready, the rest of the library waiting for the visitor (CH-266): a
      // landing read and left never downloads it, and nothing spins.
      await page.waitForTimeout(2000)
      expect(askedOnScreen).toEqual([])
      expect(await libraryLoading(demo)).toMatchObject({ songs: false })
      await expect(demo.getByTestId('library-loading-indicator')).toHaveCount(0)
      // The pointer over the app: it comes, the landing's song open and
      // live meanwhile, its four bookmarks.
      const frame = await page.locator('iframe').first().boundingBox()
      if (!frame) throw new Error('the demo has no frame')
      await page.mouse.move(
        frame.x + frame.width / 2,
        frame.y + frame.height / 2,
        {
          steps: 5,
        },
      )
      await expect
        .poll(() => libraryLoading(demo))
        .toMatchObject({ songs: true })
      const state = await pageApi(demo, 'GET', '/api/presentation/state')
      expect(JSON.stringify(state.json?.data)).toContain('ești Isus')
      const bookmarks = await pageApi(demo, 'GET', '/api/song-bookmarks')
      expect(bookmarks.json?.data as unknown[]).toHaveLength(4)
      // The app says so; search covers the songs in so far.
      await expect(
        demo.getByTestId('library-loading-indicator').first(),
      ).toContainText('Loading songs…')
      expect(await songTitles(demo, LATE_SONG)).not.toContain(LATE_SONG)

      release()
      await waitForLibrary(demo)
      // Asked for once the demo was on screen, never ahead of its own code.
      expect(askedOnScreen).toEqual([true])
      expect(await songTitles(demo, LATE_SONG)).toContain(LATE_SONG)
      expect(await songTitles(demo, FIRST_SLIDE)).toContain(DEMO_SONG)
      const bibles = await pageApi(demo, 'GET', '/api/bible/translations')
      expect((bibles.json?.data as unknown[]).length).toBeGreaterThan(0)
      await expect(demo.getByTestId('library-loading-indicator')).toHaveCount(0)
      await expect(demo.getByTestId('songs-library-loading-more')).toHaveCount(
        0,
      )
      // Its church menu offers a sign-in, with no call to find out.
      await demo.getByTestId('church-menu').click()
      await expect(demo.getByTestId('church-menu-sign-in')).toBeVisible()
      expect(memberCalls).toEqual([])
      await context.close()
    })

    test('a guest’s songs list fills in behind it, and a start cut short goes on with it', async ({
      browser,
    }) => {
      test.setTimeout(LIBRARY_TEST_TIMEOUT_MS)
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      })
      const { release, askedOnScreen } = await holdLaterSongs(context, () =>
        appOnScreen(context.pages()[0]),
      )
      const first = await context.newPage()
      await first.goto(`${publicApp.url}/songs`)
      await waitForApp(first)

      // The list opens on its first page, saying more are on their way.
      expect(await libraryLoading(first)).toMatchObject({ songs: true })
      await expect(first.getByTestId('song-card').first()).toBeVisible()
      await expect(
        first.getByTestId('songs-library-loading-more'),
      ).toBeVisible()
      expect(await songTitles(first, LATE_SONG)).not.toContain(LATE_SONG)

      // Closed before the rest arrived: the next start goes on with it.
      await first.close()
      release()
      const next = await context.newPage()
      await next.goto(`${publicApp.url}/songs`)
      await waitForApp(next)
      await waitForLibrary(next)
      expect(await songTitles(next, LATE_SONG)).toContain(LATE_SONG)
      await next
        .getByPlaceholder(/Search songs…|Caută cântări…/)
        .fill(LATE_SONG)
      await expect(
        next.getByTestId('song-card-title').filter({ hasText: LATE_SONG }),
      ).toBeVisible({ timeout: 15_000 })
      await expect(next.getByTestId('songs-library-loading-more')).toHaveCount(
        0,
      )
      expect(askedOnScreen.length).toBeGreaterThan(0)
      expect(askedOnScreen).not.toContain(false)
      await context.close()
    })
  })
