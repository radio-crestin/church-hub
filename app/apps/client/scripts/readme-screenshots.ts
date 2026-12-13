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
  type Browser,
  chromium,
  type Locator,
  type Page,
} from '@playwright/test'

import {
  type Demo,
  newSignedInPage,
  open,
  present,
  seedDemo,
  showJohn316,
} from './screenshot-demo.ts'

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

async function openSongAction(page: Page, songId: number, action: string) {
  await open(page, `/songs/${songId}`)
  await page.getByTestId('song-actions-menu').click()
  await page.getByTestId(action).click()
  await page.waitForTimeout(1000)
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
          : p.getByRole('button', { name: /^(Următor|Next)/ }).first(),
    }),
  ),
  {
    name: 'phone-songs',
    device: 'phone',
    target: (p) => p.getByRole('button', { name: /Următor|Next/ }).last(),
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
function openPage(browser: Browser, device: keyof typeof DEVICES) {
  return newSignedInPage(
    browser,
    { theme: THEME, language: LANGUAGE },
    { baseURL: BASE_URL, ...DEVICES[device] },
  )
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
