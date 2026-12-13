#!/usr/bin/env node
/**
 * Retakes the README screenshots (docs/screenshots/*.png) from a running test
 * server on a fresh database: the bundled song library and Bibles, plus a
 * small demo program, Marcaje and a presented song seeded here. No church data.
 *
 *   # a server on a fresh DB, e.g. on port 3199
 *   NODE_ENV=production CLIENT_DIST_PATH=apps/client/dist \
 *     DATABASE_PATH=<scratch>/app.db PORT=3199 bun run apps/server/src/index.ts
 *   # then, in app/apps/client
 *   SCREENSHOT_PORT=3199 node scripts/readme-screenshots.ts [name ...]
 *
 * The client must be built for that port (VITE_API_PORT / VITE_SERVER_PORT).
 * The landing page's shots (docs/landing-page.md says which) take
 * the same scenes in either theme and language, into a folder of their own:
 *   SCREENSHOT_THEME=light SCREENSHOT_LANG=ro SCREENSHOT_OUT=<dir> node …
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  chromium,
  type Locator,
  type Page,
} from '@playwright/test'

const PORT = process.env.SCREENSHOT_PORT ?? '3199'
const BASE_URL = `http://localhost:${PORT}`
const OUT_DIR =
  process.env.SCREENSHOT_OUT ??
  join(dirname(fileURLToPath(import.meta.url)), '../../../../docs/screenshots')
const THEME = process.env.SCREENSHOT_THEME === 'light' ? 'light' : 'dark'
const LANGUAGE = process.env.SCREENSHOT_LANG ?? 'en'
const VIEWPORT = { width: 1920, height: 1080 }
const PHONE_VIEWPORT = { width: 390, height: 844 }
/** The landing hero's laptop: a 1440 × 900 screen at 2x, crisp at any width. */
const LAPTOP_VIEWPORT = { width: 1440, height: 900 }
/** The slides of the demo song the landing hero steps through, in order. */
const HERO_SLIDES = [0, 1, 2, 3]

const DEMO_SONGS = [
  'Cât de mare ești Isus',
  'Lauda pe Domnul o suflete',
  'Doamne sfinte Te marim',
  'Mare e Domnul',
  'Isus e Domnul',
]

interface Shot {
  name: string
  take: (page: Page, demo: Demo) => Promise<void>
  /** The screen it is taken on; the desktop window by default. */
  device?: 'phone' | 'laptop'
  /**
   * Where the operator clicks on it: its centre is saved, as a share of the
   * screen, in targets.json beside the shots (the landing's tour cursor).
   */
  target?: (page: Page) => Locator
}

interface Demo {
  songIds: number[]
  scheduleId: number
}

async function json<T>(res: Awaited<ReturnType<APIRequestContext['get']>>) {
  if (!res.ok()) throw new Error(`${res.url()} → ${res.status()}`)
  return ((await res.json()) as { data: T }).data
}

async function signIn(context: BrowserContext) {
  const users = await json<{ id: number; isSuperAdmin: boolean }[]>(
    await context.request.get('/api/auth/local-users'),
  )
  const admin = users.find((u) => u.isSuperAdmin)
  if (!admin) throw new Error('no super admin: use a fresh database')
  await json(
    await context.request.post('/api/auth/login', {
      data: { userId: admin.id },
    }),
  )
  // A fresh database opens on its first-run onboarding, in front of every page.
  await json(
    await context.request.post('/api/settings/app_settings', {
      data: { key: 'onboarding_pending', value: 'false' },
    }),
  )
}

async function findSong(request: APIRequestContext, title: string) {
  const hits = await json<{ id: number; title: string }[]>(
    await request.get(`/api/songs/search?q=${encodeURIComponent(title)}`),
  )
  if (!hits[0]) throw new Error(`demo song not found: ${title}`)
  return hits[0].id
}

const DEMO_KEYS = ['Do major', 'Sol major', 'Re major', 'La minor', 'Fa major']

async function present(
  request: APIRequestContext,
  songId: number,
  slideIndex = 1,
) {
  await json(
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex },
    }),
  )
}

/** A real edit for Song history: the comma the first verse lacks. */
const MISSING_COMMA = { lacking: 'în slavă sus', fixed: 'în slavă, sus' }

async function addMissingComma(request: APIRequestContext, songId: number) {
  const song = await json<{
    title: string
    slides: { content: string; sortOrder: number; label: string | null }[]
  }>(await request.get(`/api/songs/${songId}`))
  const [first, ...rest] = song.slides
  if (!first?.content.includes(MISSING_COMMA.lacking)) {
    throw new Error(`no "${MISSING_COMMA.lacking}" to edit in ${song.title}`)
  }
  const content = first.content.replace(
    MISSING_COMMA.lacking,
    MISSING_COMMA.fixed,
  )
  await json(
    await request.post('/api/songs', {
      data: {
        id: songId,
        title: song.title,
        slides: [{ ...first, content }, ...rest],
      },
    }),
  )
}

async function seedDemo(request: APIRequestContext): Promise<Demo> {
  const songIds: number[] = []
  for (const title of DEMO_SONGS) songIds.push(await findSong(request, title))
  // A key on each song (Song Keys, program rows); the edit also starts each
  // song's history.
  for (const [i, id] of songIds.entries()) {
    const song = await json<{ title: string }>(
      await request.get(`/api/songs/${id}`),
    )
    await json(
      await request.post('/api/songs', {
        data: { id, title: song.title, keyLine: DEMO_KEYS[i] },
      }),
    )
  }

  await addMissingComma(request, songIds[0])

  const schedule = await json<{ id: number }>(
    await request.post('/api/schedules', {
      data: { title: 'Duminică dimineața' },
    }),
  )
  const translations = await json<{ id: number }[]>(
    await request.get('/api/bible/translations'),
  )
  const passage = {
    translationId: translations[0].id,
    bookCode: 'JHN',
    bookName: 'Ioan',
    startChapter: 3,
    startVerse: 16,
    endChapter: 3,
    endVerse: 18,
  }
  const items = [
    { songId: songIds[0] },
    { songId: songIds[1] },
    { biblePassage: passage },
    { songId: songIds[2] },
    { songId: songIds[3] },
  ]
  for (const data of items)
    await json(
      await request.post(`/api/schedules/${schedule.id}/items`, { data }),
    )
  for (const songId of songIds.slice(0, 4))
    await json(await request.post('/api/song-bookmarks', { data: { songId } }))

  // Song Keys lists what was presented.
  for (const songId of songIds.slice(1)) await present(request, songId)
  await json(await request.post('/api/presentation/stop'))
  return { songIds, scheduleId: schedule.id }
}

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
}

async function openSongAction(page: Page, songId: number, action: string) {
  await open(page, `/songs/${songId}`)
  await page.getByTestId('song-actions-menu').click()
  await page.getByTestId(action).click()
  await page.waitForTimeout(1000)
}

/** Ioan 3:16 on the screens: a reference opens its chapter, Enter presents. */
async function showJohn316(p: Page) {
  await open(p, '/bible')
  const search = p.getByPlaceholder(/search|caută/i).first()
  await search.fill('Ioan 3:16')
  await p.waitForTimeout(2000)
  await search.press('Enter')
  await p.waitForTimeout(2000)
}

const SHOTS: Shot[] = [
  // Before anything is live: /songs opens the live song when there is one.
  { name: 'songs-list', take: (p) => open(p, '/songs') },
  // The landing's tour, on the laptop: Songs, then a search.
  {
    name: 'app-songs',
    device: 'laptop',
    take: (p) => open(p, '/songs'),
    target: (p) => p.getByRole('link', { name: /^(Cântări|Songs)/ }).first(),
  },
  {
    name: 'app-search',
    device: 'laptop',
    take: async (p) => {
      await open(p, '/songs')
      await p
        .getByPlaceholder(/caută|search/i)
        .first()
        .fill('Cât de mare')
      await p.waitForTimeout(1500)
    },
    target: (p) => p.getByPlaceholder(/caută|search/i).first(),
  },
  {
    name: 'control-room',
    take: async (p, d) => {
      await present(p.request, d.songIds[0])
      await open(p, '/present')
    },
  },
  {
    name: 'songs-view',
    take: async (p, d) => {
      await present(p.request, d.songIds[0])
      await open(p, `/songs/${d.songIds[0]}`)
    },
  },
  // The landing hero: the song view with each slide live in turn, as the
  // operator moves through it (app/apps/landing, src/screenshots.ts).
  ...HERO_SLIDES.map(
    (slideIndex): Shot => ({
      name: `app-slide-${slideIndex}`,
      device: 'laptop',
      take: async (p, d) => {
        await present(p.request, d.songIds[0], slideIndex)
        await open(p, `/songs/${d.songIds[0]}`)
      },
      // The first verse is clicked; the others come with Next.
      target: (p) =>
        slideIndex === 0
          ? p.getByText(/cât ești Tu de frumos/).first()
          : p.getByRole('button', { name: /^(Următorul|Next)/ }).first(),
    }),
  ),
  {
    name: 'phone-songs',
    device: 'phone',
    target: (p) => p.getByRole('button', { name: /Următorul|Next/ }).last(),
    take: async (p, d) => {
      await present(p.request, d.songIds[0])
      await open(p, `/songs/${d.songIds[0]}`)
    },
  },
  {
    name: 'song-editor',
    take: (p, d) => open(p, `/songs/${d.songIds[0]}?edit=slides`),
  },
  {
    name: 'song-history',
    take: (p, d) => openSongAction(p, d.songIds[0], 'song-history'),
  },
  { name: 'schedules', take: (p) => open(p, '/schedules') },
  {
    name: 'schedule-song',
    take: (p, d) => open(p, `/schedules/${d.scheduleId}`),
  },
  { name: 'gallery', take: (p) => open(p, '/gallery') },
  { name: 'livestream', take: (p) => open(p, '/livestream') },
  {
    name: 'music',
    take: async (p) => {
      await open(p, '/music')
      await p.getByText('Sample Hymns').first().click()
      await p.waitForTimeout(1500)
    },
  },
  { name: 'song-key', take: (p) => open(p, '/song-key') },
  {
    name: 'screen-editor',
    take: async (p) => {
      await open(p, '/settings/screens')
      await p.getByRole('button', { name: 'Edit layout' }).first().click()
      await p.waitForTimeout(2500)
    },
  },
  { name: 'control-room-settings', take: (p) => open(p, '/settings/screens') },
  { name: 'backup', take: (p) => open(p, '/settings/backup') },
  { name: 'settings', take: (p) => open(p, '/settings/users') },
  // Last: presenting a verse takes the song off the screens.
  { name: 'bible', take: showJohn316 },
  // The landing's tour, on the laptop: the verse, then the live stream.
  {
    name: 'app-bible',
    device: 'laptop',
    take: showJohn316,
    target: (p) => p.getByPlaceholder(/search|caută/i).first(),
  },
  { name: 'app-live', device: 'laptop', take: (p) => open(p, '/livestream') },
]

const DEVICES = {
  desktop: { viewport: VIEWPORT },
  laptop: { viewport: LAPTOP_VIEWPORT, deviceScaleFactor: 2 },
  phone: { viewport: PHONE_VIEWPORT, deviceScaleFactor: 3, isMobile: true },
}

/** A signed-in page on a device: its window and pixel density. */
async function openPage(browser: Browser, device: keyof typeof DEVICES) {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    colorScheme: THEME,
    ...DEVICES[device],
  })
  await signIn(context)
  // The README is in English; the saved language would win over localStorage.
  await context.route('**/api/settings/app_settings/language', (route) =>
    route.fulfill({ json: { data: { key: 'language', value: LANGUAGE } } }),
  )
  // A fresh database saves the dark theme, which would win over colorScheme.
  await context.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: THEME } } }),
  )
  return context.newPage()
}

/** The centre of a shot's target, as a share of the screen, into targets.json. */
async function saveTarget(page: Page, shot: Shot) {
  if (!shot.target) return
  const box = await shot.target(page).boundingBox()
  const size = page.viewportSize()
  if (!box || !size)
    throw new Error(`${shot.name}: its target is not on screen`)
  const file = join(OUT_DIR, 'targets.json')
  const targets = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  targets[shot.name] = {
    x: Number(((box.x + box.width / 2) / size.width).toFixed(4)),
    y: Number(((box.y + box.height / 2) / size.height).toFixed(4)),
  }
  writeFileSync(file, `${JSON.stringify(targets, null, 2)}\n`)
}

async function main() {
  const only = process.argv.slice(2)
  const browser = await chromium.launch()
  const pages = {
    desktop: await openPage(browser, 'desktop'),
    laptop: await openPage(browser, 'laptop'),
    phone: await openPage(browser, 'phone'),
  }
  const demo = await seedDemo(pages.desktop.request)
  for (const shot of SHOTS) {
    if (only.length && !only.includes(shot.name)) continue
    const page = pages[shot.device ?? 'desktop']
    await shot.take(page, demo)
    await page.screenshot({ path: join(OUT_DIR, `${shot.name}.png`) })
    await saveTarget(page, shot)
    process.stdout.write(`✓ ${shot.name}\n`)
  }
  await browser.close()
}

await main()
