import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FIRST_SCREEN_WAIT_MS } from '../src/features/navigation/service/withinFirstScreenWait'

/**
 * A main page opened from the sidebar (or a phone's tab) shows its real
 * content in its first frame: no spinner, skeleton or empty list that fills
 * in later. Each page's route loader brings what it shows first into the
 * cache (warmed ahead once the app is idle), and Songs, Bible and Programs
 * open straight on the song, chapter and program last open there.
 */

const DESKTOP = { width: 1400, height: 900 }
const PHONE = { width: 360, height: 740 }

/** What a page shows once its data is in, never before. */
interface PageCheck {
  id: string
  url: RegExp
  content: string
}

const stamp = Date.now()
const song = { id: 0, title: `E2E Instant Song ${stamp}` }
const program = { id: 0, title: `E2E Instant Program ${stamp}` }

const songsCheck = (): PageCheck => ({
  id: 'songs',
  url: new RegExp(`/songs/${song.id}(\\?|$)`),
  // The song's own actions: drawn only once the song is in.
  content: '[data-testid="song-actions-menu"]',
})
const BIBLE: PageCheck = {
  id: 'bible',
  url: /\/bible\?.*chapter=3/,
  content: '[data-verse]',
}
const programsCheck = (): PageCheck => ({
  id: 'schedules',
  url: new RegExp(`/schedules/${program.id}(\\?|$)`),
  content: '[data-testid="schedule-title-edit"]',
})
const CONTROL_ROOM: PageCheck = {
  id: 'present',
  url: /\/present/,
  content: '[data-testid="control-room-queue"]',
}
const OTHER_PAGES: PageCheck[] = [
  {
    id: 'gallery',
    url: /\/gallery/,
    content: '[data-testid="gallery-item"], [data-testid="gallery-empty"]',
  },
  {
    id: 'livestream',
    url: /\/livestream/,
    content: '[data-testid="livestream-scenes"]',
  },
  {
    id: 'videos',
    url: /\/livestream-videos/,
    content:
      '[data-testid="secret-page-card"], [data-testid="videos-cloud-off"]',
  },
  {
    id: 'music',
    url: /\/music/,
    content:
      '[data-testid="music-track-list"], [data-testid="music-track-panel"] p',
  },
  {
    id: 'song_key',
    url: /\/song-key/,
    content: '[data-testid="song-key-list"] p',
  },
  {
    id: 'live_translation',
    url: /\/live-translation/,
    content: '[data-testid="live-translation-listener-link"]',
  },
  {
    id: 'chat',
    url: /\/chat/,
    content: '[data-testid="chat-message"], [data-testid="chat-empty"]',
  },
  {
    id: 'automations',
    url: /\/automations/,
    content: '[data-testid^="automation-switch-"]',
  },
  {
    id: 'mixing',
    url: /\/mixing/,
    content: '[data-testid="mixing-add-mixer"], [data-testid^="mixing-strip"]',
  },
  {
    id: 'settings',
    url: /\/settings\/appearance/,
    content: '[data-testid="settings-panel"] button',
  },
]

/** Holds the answers to `url` until told to let them through. */
async function holdAnswers(page: Page, url: RegExp) {
  let answer = () => {}
  const mayAnswer = new Promise<void>((resolve) => {
    answer = resolve
  })
  let ask = () => {}
  const asked = new Promise<void>((resolve) => {
    ask = resolve
  })
  await page.route(url, async (route) => {
    ask()
    await mayAnswer
    await route.fallback()
  })
  return { asked, answer }
}

/**
 * Watches every DOM change after the click, before it is painted: any
 * spinner, skeleton or busy region that appears, every change in which the
 * page left (its root gone from the page area) is replaced by one without
 * its content (a page may retitle itself while it stays), and,
 * with a slide live, every preview drawn without it.
 */
function watchNextPage({
  content,
  liveText,
}: {
  content: string
  liveText?: string
}) {
  const INDICATORS =
    '.animate-spin, .animate-pulse, [aria-busy="true"], [role="progressbar"]'
  const main = () => document.querySelector('main')
  // Its own box, taken out of the document while the page is kept hidden.
  const leftPage = document.querySelector('[data-page-area] > * > *')
  const left = leftPage?.textContent?.slice(0, 60) ?? ''
  const seen = new Set(main()?.querySelectorAll(INDICATORS) ?? [])
  const probe = {
    left,
    indicators: [] as string[],
    withoutContent: [] as string[],
    previewsWithoutLive: 0,
    previewsWithLive: 0,
    urlFrame: null as number | null,
    contentFrame: null as number | null,
  }
  const check = () => {
    const page = main()
    if (!page) return
    for (const el of page.querySelectorAll(INDICATORS)) {
      const box = el.getBoundingClientRect()
      if (seen.has(el) || (box.width === 0 && box.height === 0)) continue
      seen.add(el)
      probe.indicators.push(el.outerHTML.slice(0, 160))
    }
    if (leftPage?.isConnected) return
    if (!page.querySelector(content)) {
      probe.withoutContent.push(page.innerText.slice(0, 120))
    }
    if (!liveText) return
    for (const preview of page.querySelectorAll(
      '[data-testid="live-preview"]',
    )) {
      if (preview.textContent?.includes(liveText)) probe.previewsWithLive++
      else probe.previewsWithoutLive++
    }
  }
  const win = window as unknown as { __nextPageObserver?: MutationObserver }
  win.__nextPageObserver?.disconnect()
  const observer = new MutationObserver(check)
  win.__nextPageObserver = observer
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'aria-busy', 'data-app-pending', 'hidden'],
  })
  // Counts the frames from the address changing to the page's content in it.
  const leftHref = location.href
  let frame = 0
  const tick = () => {
    frame++
    if (probe.urlFrame === null && location.href !== leftHref) {
      probe.urlFrame = frame
    }
    if (
      probe.urlFrame !== null &&
      probe.contentFrame === null &&
      main()?.querySelector(content)
    ) {
      probe.contentFrame = frame
    }
    if (probe.contentFrame === null && frame < 600) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  Object.assign(window, { __nextPage: probe })
}

interface NextPageProbe {
  left: string
  indicators: string[]
  withoutContent: string[]
  previewsWithoutLive: number
  previewsWithLive: number
  urlFrame: number | null
  contentFrame: number | null
}

const readNextPage = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __nextPage: NextPageProbe }).__nextPage,
  )

/** Frames allowed between the address changing and the content painted. */
const MAX_FRAMES_TO_CONTENT = 2

async function expectWholeInFirstFrame(
  page: Page,
  check: PageCheck,
  {
    linkPrefix = 'sidebar-link',
    liveText,
  }: { linkPrefix?: string; liveText?: string } = {},
) {
  await page.evaluate(watchNextPage, { content: check.content, liveText })
  const started = Date.now()
  await page.getByTestId(`${linkPrefix}-${check.id}`).first().click()
  await expect(page).toHaveURL(check.url)
  await expect(
    page.locator('main').locator(check.content).first(),
  ).toBeAttached()
  const shownAfterMs = Date.now() - started
  // Anything that would load in after the first frame has had time to show.
  await page.waitForTimeout(400)
  const probe = await readNextPage(page)
  expect(probe.left, 'the page left was found').not.toBe('')
  expect(
    probe.withoutContent,
    `${check.id}: a frame without its content`,
  ).toEqual([])
  expect(probe.indicators, `${check.id}: a loading indicator`).toEqual([])
  expect(
    probe.previewsWithoutLive,
    `${check.id}: a preview drawn without the live slide`,
  ).toBe(0)
  if (liveText) {
    expect(
      probe.previewsWithLive,
      `${check.id}: a preview drawn`,
    ).toBeGreaterThan(0)
  }
  expect(probe.urlFrame, `${check.id}: the address changed`).not.toBeNull()
  expect(
    probe.contentFrame,
    `${check.id}: its content was painted`,
  ).not.toBeNull()
  const framesToContent = probe.contentFrame! - probe.urlFrame!
  expect(
    framesToContent,
    `${check.id}: frames from the address to the content`,
  ).toBeLessThanOrEqual(MAX_FRAMES_TO_CONTENT)
  test.info().annotations.push({
    type: 'shown after',
    description: `${check.id}: ${shownAfterMs} ms, ${framesToContent} frames after the address`,
  })
}

const BIBLE_CHAPTER_URL = '/bible?book=43&bookName=Ioan&chapter=3'

interface BibleReloadProbe {
  booksListShown: boolean
  versesLost: boolean
}

/** From the document's start: whether the books list ever showed, or the chapter left once shown. */
function watchBibleReload() {
  const probe = { booksListShown: false, versesLost: false }
  let versesShown = false
  const check = () => {
    if (document.querySelector('[data-testid="bible-books-list"]')) {
      probe.booksListShown = true
    }
    const hasVerses = !!document.querySelector('[data-verse]')
    if (hasVerses) versesShown = true
    else if (versesShown) probe.versesLost = true
  }
  new MutationObserver(check).observe(document, {
    subtree: true,
    childList: true,
  })
  Object.assign(window, { __bibleReload: probe })
}

async function createSong(request: APIRequestContext) {
  const created = await request.post('/api/songs', {
    data: {
      title: song.title,
      slides: [{ content: `<p>${song.title}</p>`, sortOrder: 0 }],
    },
  })
  expect(created.status()).toBe(201)
  return ((await created.json()).data as { id: number }).id
}

async function createProgram(request: APIRequestContext) {
  const created = await request.post('/api/schedules', {
    data: { title: program.title },
  })
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).data.id as number
  await request.post(`/api/schedules/${id}/items`, {
    data: { songId: song.id },
  })
  return id
}

/** Reads a chapter, a song and a program, so the sidebar reopens them. */
async function openLastPages(page: Page) {
  await page.goto(BIBLE_CHAPTER_URL)
  await expect(page.locator('[data-verse]').first()).toBeVisible()
  await page.goto(`/songs/${song.id}`)
  await expect(page.locator('main h1').first()).toBeVisible()
  await page.goto(`/schedules/${program.id}`)
  await expect(page.locator('main h1').first()).toBeVisible()
}

/**
 * Pages open on their data alone, whatever this machine's speed: no timer as
 * long as a page's first-screen wait runs out, so none opens a page before
 * its data is in, and none holds one back once it is. What the wait running
 * out shows is a case of its own below.
 */
async function openOnDataAlone(page: Page) {
  await page.addInitScript((waitMs) => {
    const setTimer = window.setTimeout
    const setShortTimer = (
      run: TimerHandler,
      ms?: number,
      ...args: unknown[]
    ) => (ms !== undefined && ms >= waitMs ? 0 : setTimer(run, ms, ...args))
    window.setTimeout = setShortTimer as typeof window.setTimeout
  }, FIRST_SCREEN_WAIT_MS)
}

/** The app loads every sidebar page once it is idle, Settings the last. */
async function pagesLoadedAhead(page: Page) {
  await page.waitForFunction(() => {
    const { cachedMatchesSnapshot } = (
      window as unknown as {
        __TSR_ROUTER__: {
          stores: {
            cachedMatchesSnapshot: {
              state: { routeId: string; status: string }[]
            }
          }
        }
      }
    ).__TSR_ROUTER__.stores
    return cachedMatchesSnapshot.state.some(
      ({ routeId, status }) =>
        routeId === '/settings/appearance' && status === 'success',
    )
  })
}

async function startOn(
  page: Page,
  { viewport, theme }: { viewport: typeof DESKTOP; theme: 'light' | 'dark' },
) {
  await openOnDataAlone(page)
  await setAppLanguage(page, 'en')
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
  await page.setViewportSize(viewport)
  await page.request.post('/api/presentation/clear-temporary')
  await openLastPages(page)
  await page.goto('/present')
  await expect(page.locator('html')).toHaveClass(new RegExp(theme))
  await expect(page.locator('main h1').first()).toBeVisible()
  await pagesLoadedAhead(page)
}

test.describe('Main pages show their content in their first frame', () => {
  test.beforeAll(async ({ request }) => {
    song.id = await createSong(request)
    program.id = await createProgram(request)
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/schedules/${program.id}`)
    await request.delete(`/api/songs/${song.id}`)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`every sidebar page, ${theme}`, async ({ page }) => {
      test.setTimeout(90_000)
      await startOn(page, { viewport: DESKTOP, theme })
      for (const check of [
        songsCheck(),
        BIBLE,
        programsCheck(),
        ...OTHER_PAGES,
        CONTROL_ROOM,
      ]) {
        await expectWholeInFirstFrame(page, check)
      }
    })
  }

  test('every tab on a phone', async ({ page }) => {
    test.setTimeout(60_000)
    await startOn(page, { viewport: PHONE, theme: 'dark' })
    // A song's and a program's own phone bar stands in for the tabs: each
    // page is opened from the control room, back in the app's history.
    const backToControlRoom = async () => {
      await page.goBack()
      await expect(page).toHaveURL(/\/present/)
      await expect(page.getByTestId('control-room-queue')).toBeVisible()
    }
    const chat = OTHER_PAGES.find((check) => check.id === 'chat')!
    for (const check of [songsCheck(), BIBLE, chat]) {
      await expectWholeInFirstFrame(page, check, { linkPrefix: 'mobile-tab' })
      // A reopened song or chapter has its section's own search behind it.
      if (check !== chat) {
        await page.goBack()
        await expect(page).toHaveURL(/\/(songs|bible)\/?(\?|$)/)
        await expect(page.locator('[data-verse]')).toHaveCount(0)
      }
      await backToControlRoom()
    }
    // Programs opens from the menu button.
    await page.getByTestId('phone-menu-button').click()
    await expectWholeInFirstFrame(page, programsCheck())
    await backToControlRoom()
  })

  test('a song opened before it is loaded shows as soon as it is in', async ({
    page,
  }) => {
    await openOnDataAlone(page)
    await setAppLanguage(page, 'en')
    await page.setViewportSize(PHONE)
    await page.goto(`/songs/${song.id}`)
    const content = page.locator('main').locator(songsCheck().content)
    await expect(content).toBeVisible()
    const similar = await holdAnswers(page, /\/api\/songs\/\d+\/similar/)
    const songList = await holdAnswers(page, /\/api\/songs\?/)
    await page.goto('/present')
    // The song is on its way (loaded ahead) when its tab is pressed, which
    // loads the songs page ahead as well (50 ms after the finger is on it).
    await similar.asked
    await page.getByTestId('mobile-tab-songs').click()
    await expect(page).toHaveURL(songsCheck().url)
    await songList.asked
    const listIn = page.waitForResponse(/\/api\/songs\?/)
    songList.answer()
    // The songs page goes into the history behind the song. When it is ready
    // first, the router turns to the song, which is still on its way: once all
    // that is done, the page before still shows.
    await (await listIn).finished()
    await page.evaluate(
      () => new Promise((done) => requestIdleCallback(() => done(null))),
    )
    await expect(page.getByTestId('control-room-queue')).toBeVisible()
    await expect(content).toHaveCount(0)
    similar.answer()
    // Nothing but its answers was missing, and no loading time is kept to.
    await expect(content).toBeVisible()
  })

  test('a song whose versions answer late opens without them, and only they fill in', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize(DESKTOP)
    await page.goto(`/songs/${song.id}`)
    const main = page.locator('main')
    const title = main.locator('h1').first()
    const versions = main.getByTestId('version-current-row')
    const noOthers = main.getByTestId('versions-empty-state')
    await expect(noOthers).toBeVisible()
    // Left first: what the song's own page still asks is not what is waited for.
    await page.goto('about:blank')
    const late = await holdAnswers(page, /\/api\/songs\/\d+\/(?:group|similar)/)
    await page.goto('/present')
    await late.asked
    // On screen before the watch starts: it is the page left.
    await expect(page.getByTestId('control-room-queue')).toBeVisible()
    await page.evaluate(watchNextPage, { content: songsCheck().content })
    await page.getByTestId('sidebar-link-songs').click()
    // The wait is over before the answers: the song opens, whole but for them.
    await expect(main.locator(songsCheck().content)).toBeVisible()
    await expect(title).toHaveText(song.title)
    await expect(versions).toHaveCount(0)
    const shown = await title.boundingBox()
    const probe = await readNextPage(page)
    expect(probe.withoutContent, 'a frame without the song').toEqual([])
    expect(probe.indicators, "only the versions' loading sign").toHaveLength(1)
    late.answer()
    await expect(versions).toContainText(song.title)
    await expect(noOthers).toBeVisible()
    await expect(main.locator('.animate-spin')).toHaveCount(0)
    expect(await title.boundingBox()).toEqual(shown)
  })

  test('a slide live is in every preview from its first frame', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    // The slide's text is whole at once, not typed in.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await startOn(page, { viewport: DESKTOP, theme: 'dark' })
    await page.request.post('/api/presentation/temporary-song', {
      data: { songId: song.id, slideIndex: 0 },
    })
    await expect(page.getByTestId('live-preview').first()).toContainText(
      song.title,
    )
    try {
      for (const check of [
        songsCheck(),
        BIBLE,
        programsCheck(),
        CONTROL_ROOM,
      ]) {
        await expectWholeInFirstFrame(page, check, { liveText: song.title })
      }
    } finally {
      await page.request.post('/api/presentation/clear-temporary')
    }
  })

  for (const slowTranslation of [false, true]) {
    const title = slowTranslation
      ? 'reloading on a chapter keeps it when the translation arrives late'
      : 'reloading on a chapter shows it from the first frame'
    test(title, async ({ page }) => {
      await setAppLanguage(page, 'en')
      await page.setViewportSize(DESKTOP)
      await page.goto(BIBLE_CHAPTER_URL)
      await expect(page.locator('[data-verse]').first()).toBeVisible()
      if (slowTranslation) {
        // Past the first-screen wait: the page opens before it is known.
        await page.route(
          '**/api/settings/app_settings/selected_bible_translations',
          async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 1500))
            await route.fallback()
          },
        )
      }
      await page.addInitScript(watchBibleReload)
      await page.reload()
      await expect(page.locator('[data-verse]').first()).toBeVisible()
      // Long enough for the late translation to arrive and settle.
      await page.waitForTimeout(2500)
      await expect(page).toHaveURL(/chapter=3/)
      await expect(page.locator('[data-verse]').first()).toBeVisible()
      const probe = await page.evaluate(
        () =>
          (window as unknown as { __bibleReload: BibleReloadProbe })
            .__bibleReload,
      )
      expect(probe.booksListShown, 'the books list showed').toBe(false)
      expect(probe.versesLost, 'the chapter left the screen').toBe(false)
    })
  }

  test('the hub answering late moves none of the livestream scenes', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize(DESKTOP)
    let answer = () => {}
    const answered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route('**/api/church-videos', async (route) => {
      await answered
      await route.fallback()
    })
    await page.goto('/livestream')
    const scenes = page.getByTestId('livestream-scenes')
    const watchPage = page.getByTestId('hls-player')
    await expect(scenes).toBeVisible()
    await page.getByTestId('player-hls').click()
    await expect(watchPage).toHaveCount(0)
    const before = await scenes.boundingBox()
    answer()
    await expect(watchPage).toBeVisible()
    expect(await scenes.boundingBox()).toEqual(before)
  })

  test('the app loads the pages ahead once it is idle', async ({ page }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize(DESKTOP)
    const warmed = [
      page.waitForRequest(/\/api\/media\/backgrounds/),
      page.waitForRequest(/\/api\/music\/playlists/),
      page.waitForRequest(/\/api\/songs\?.*presentedOnly=true/),
    ]
    await page.goto('/present')
    await Promise.all(warmed)
  })
})
