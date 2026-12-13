#!/usr/bin/env bun
/**
 * Renders the phone app's store graphics (docs/store-listing.md says where
 * each one goes) into store-assets/<lang>/ at the repo root, which git
 * ignores: Google Play's icon, feature graphic and phone screenshots, and the
 * App Store's iPhone 6.9" and iPad 13" (landscape) screenshots, in the light
 * theme. Most are the real client, paired, on a test server this script
 * starts on a fresh database holding only made-up songs and a public-domain
 * Bible (store-demo.ts), and stops; the last two are the phone app with no
 * church computer (store-phone.ts).
 *
 *   # in app/apps/client: the client built for the port, then the graphics
 *   VITE_API_PORT=<port> VITE_SERVER_PORT=<port> bun run build
 *   STORE_PORT=<port> [STORE_LANG=en] bun scripts/store-assets.ts
 *
 * The server takes STORE_PORT and the next port (its LAN stand-in); the
 * services it would call point at STORE_PORT + 2, where nothing listens.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  type Page,
} from '@playwright/test'

import {
  type Demo,
  newSignedInPage,
  open,
  present,
  stopPresenting,
} from './screenshot-demo.ts'
import { seedStoreDemo } from './store-demo.ts'
import { type PhoneDevice, takePhoneScenes } from './store-phone.ts'
import { fetchBibleXml } from '../src/features/phone-browse/service/radioCrestinBible.ts'

const PORT = Number(process.env.STORE_PORT ?? '3199')
const LANGUAGE = process.env.STORE_LANG === 'en' ? 'en' : 'ro'
const BASE_URL = `http://localhost:${PORT}`
const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT_DIR = join(APP_DIR, '../store-assets', LANGUAGE)
const SERVER_DATA_DIR = join(OUT_DIR, '.server')
const ICON_SVG = join(APP_DIR, 'tauri/app-icon.svg')
/** Square and opaque: Play rounds the corners itself. */
const ICON_SQUARE_PNG = join(APP_DIR, 'tauri/app-icon-ios.png')

const TAGLINE = {
  ro: 'Cântările și Biblia pe ecranul bisericii, de pe telefon',
  en: 'Songs and the Bible on the church screen, from your phone',
}[LANGUAGE]

/** Each store's screen, in CSS pixels × density = the size it asks for. */
const DEVICES = {
  // Google Play phone: 1080 × 1920 (432 wide, so the tabs fit).
  'google-play/phone': {
    viewport: { width: 432, height: 768 },
    deviceScaleFactor: 2.5,
    isMobile: true,
    hasTouch: true,
  },
  // App Store iPhone 6.9": 1320 × 2868.
  'app-store/iphone-6.9': {
    viewport: { width: 440, height: 956 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  // App Store iPad 13", in landscape: 2752 × 2064. Its 1376 px hold the
  // wide layout whole; in portrait the control room runs off the screen.
  'app-store/ipad-13': {
    viewport: { width: 1376, height: 1032 },
    deviceScaleFactor: 2,
    hasTouch: true,
  },
} satisfies Record<PhoneDevice, BrowserContextOptions>

/** John 3:16, found by its words. */
const JOHN_3_16_WORDS = {
  ro: 'a iubit Dumnezeu lumea',
  en: 'God so loved the world',
}[LANGUAGE]

interface Scene {
  /** The file name; its number is its place in the listing. */
  name: string
  take: (page: Page, demo: Demo) => Promise<void>
}

/** Sunday, 10:00: the slides' clock shows the time of a service. */
const SERVICE_TIME = new Date(2026, 11, 13, 10, 0)

async function post(page: Page, path: string) {
  const res = await page.request.post(path)
  if (!res.ok()) throw new Error(`${path} → ${res.status()}`)
}

/** The program on the screens, its first song's chorus live. */
async function runProgram(page: Page, demo: Demo) {
  await post(page, `/api/schedules/${demo.scheduleId}/run`)
  await open(page, '/present')
  await page
    .getByTestId('control-room-queue')
    .getByTestId('schedule-sub-item-1')
    .click()
  // Opened again, from its top: the click scrolled the page.
  await open(page, '/present')
}

/** Nothing on the screens: no program running, no slide shown. */
async function clearScreens(page: Page) {
  await post(page, '/api/schedules/automation/stop')
  await stopPresenting(page.request)
}

/** A verse found by its words (Enter searches), then on the screens: its result opens it, Enter presents. */
async function showVerseFound(page: Page, words: string) {
  await open(page, '/bible')
  const search = page
    .getByPlaceholder(/search|caută/i)
    .filter({ visible: true })
    .first()
  await search.fill(words)
  await search.press('Enter')
  await page.getByTestId('bible-search-result').first().click()
  await page.waitForTimeout(1500)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(2000)
}

/** No field focused: the search box is focused on arrival. */
async function blurFocus(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
}

/** In the order they are taken: each leaves the screens as the next needs. */
const SCENES: Scene[] = [
  {
    // Nothing live: /songs opens the live song when there is one.
    name: '2-songs',
    take: async (page) => {
      await clearScreens(page)
      await open(page, '/songs')
      await blurFocus(page)
    },
  },
  {
    // The plan for the service, item by item: on a phone, scrolled past the
    // preview, which stays pinned above the list, small, with the song live.
    name: '5-program',
    take: async (page, demo) => {
      const path = `/schedules/${demo.scheduleId}`
      await present(page.request, demo.songIds[0])
      await open(page, path)
      const pinned = await page
        .getByTestId('schedule-item')
        .first()
        .evaluate((item) => {
          // Room for the pinned preview and the list's toolbar.
          item.style.scrollMarginTop = '170px'
          item.scrollIntoView({ block: 'start' })
          return item.getBoundingClientRect().top <= 180
        })
      // A tall screen scrolls only part way, its full preview over the
      // toolbar; the list fits there from the top.
      if (!pinned) await open(page, path)
      await page.waitForTimeout(500)
    },
  },
  {
    name: '1-song-live',
    take: async (page, demo) => {
      await present(page.request, demo.songIds[0])
      await open(page, `/songs/${demo.songIds[0]}`)
    },
  },
  { name: '3-control-room', take: runProgram },
  {
    // With a song live, the wide Bible page shows it in place of the search.
    name: '4-bible',
    take: async (page) => {
      await clearScreens(page)
      await showVerseFound(page, JOHN_3_16_WORDS)
    },
  },
]

/** Starts the test server on a fresh database; resolves once it is ready. */
function startServer(): Promise<ChildProcess> {
  rmSync(SERVER_DATA_DIR, { recursive: true, force: true })
  mkdirSync(SERVER_DATA_DIR, { recursive: true })
  const nowhere = `http://127.0.0.1:${PORT + 2}`
  const server = spawn('bun', ['run', 'apps/server/src/index.ts'], {
    cwd: APP_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CLIENT_DIST_PATH: 'apps/client/dist',
      DATABASE_PATH: join(SERVER_DATA_DIR, 'app.db'),
      CHURCH_HUB_STREAMS_DIR: join(SERVER_DATA_DIR, 'streams'),
      CHURCH_HUB_SECRET_STORE: 'file',
      PORT: String(PORT),
      CHURCH_HUB_LISTEN_HOST: '127.0.0.1',
      CHURCH_HUB_TEST_LAN_PORT: String(PORT + 1),
      CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      CHURCH_HUB_AUDIO_SERVER_PORT: String(PORT + 2),
      CHURCH_HUB_SIGNALING_URL: nowhere,
      CHURCH_HUB_SYNC_URL: nowhere,
      CHURCH_HUB_BACKEND_URL: nowhere,
      CHURCH_HUB_PUBLIC_APP_URL: nowhere,
      CHURCH_HUB_BACKUP_PUBLIC_SOURCES: '',
    },
  })
  return new Promise((resolve, reject) => {
    let log = ''
    const onOutput = (chunk: Buffer) => {
      log += chunk.toString()
      if (log.includes('[startup] === Server Ready')) resolve(server)
    }
    server.stdout?.on('data', onOutput)
    server.stderr?.on('data', onOutput)
    server.on('exit', (code) =>
      reject(new Error(`the server exited (${code}):\n${log.slice(-2000)}`)),
    )
  })
}

function dataUrl(path: string, type: string) {
  return `data:${type};base64,${readFileSync(path).toString('base64')}`
}

/** Inter as the app bundles it, Latin and Latin Extended (ș, ț). */
function interFontFaces() {
  return ['latin', 'latin-ext']
    .map((subset) => {
      const file = fileURLToPath(
        import.meta.resolve(
          `@fontsource-variable/inter/files/inter-${subset}-wght-normal.woff2`,
        ),
      )
      return `@font-face { font-family: Inter; font-weight: 100 900; src: url(${dataUrl(file, 'font/woff2')}) format('woff2'); }`
    })
    .join('\n')
}

/**
 * Play's app icon: 512 × 512, the full square, as a 32-bit PNG. A canvas
 * keeps the alpha channel a page screenshot of an opaque image drops.
 */
async function renderPlayIcon(browser: Browser) {
  const page = await browser.newPage()
  const png = await page.evaluate(
    async (src) => {
      const image = new Image()
      image.src = src
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 512
      const context = canvas.getContext('2d')
      if (!context) throw new Error('no 2d canvas')
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, 512, 512)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    dataUrl(ICON_SQUARE_PNG, 'image/png'),
  )
  writeFileSync(
    join(OUT_DIR, 'google-play/icon-512.png'),
    Buffer.from(png, 'base64'),
  )
  await page.close()
}

/** Play's feature graphic, 1024 × 500: the mark, the name and the tagline. */
async function renderFeatureGraphic(browser: Browser) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 } })
  await page.setContent(`<style>
    ${interFontFaces()}
    body {
      margin: 0; width: 1024px; height: 500px; box-sizing: border-box;
      padding: 0 96px; display: flex; align-items: center; gap: 48px;
      background: #111111; font-family: Inter, sans-serif;
    }
    h1 { margin: 0; color: #ffffff; font-size: 64px; line-height: 72px; font-weight: 600; letter-spacing: -0.02em; }
    p { margin: 16px 0 0; color: #a6a6a6; font-size: 28px; line-height: 38px; font-weight: 400; text-wrap: balance; }
  </style>
  <img src="${dataUrl(ICON_SVG, 'image/svg+xml')}" width="184" height="184">
  <div><h1>Church Hub</h1><p>${TAGLINE}</p></div>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: join(OUT_DIR, 'google-play/feature-graphic.png'),
  })
  await page.close()
}

async function screenshot(page: Page, folder: string, name: string) {
  await page.screenshot({ path: join(OUT_DIR, folder, `${name}.png`) })
  process.stdout.write(`✓ ${folder}/${name}\n`)
}

/** The paired client's scenes on each device, on the test server. */
async function renderScreenshots(browser: Browser, bibleXml: string) {
  let demo: Demo | undefined
  for (const [folder, device] of Object.entries(DEVICES)) {
    const page = await newSignedInPage(
      browser,
      { theme: 'light', language: LANGUAGE },
      { baseURL: BASE_URL, ...device },
    )
    await page.clock.setFixedTime(SERVICE_TIME)
    demo ??= await seedStoreDemo(page.request, LANGUAGE, bibleXml)
    for (const scene of SCENES) {
      await scene.take(page, demo)
      await screenshot(page, folder, scene.name)
    }
    await page.context().close()
  }
}

async function main() {
  for (const folder of ['google-play', ...Object.keys(DEVICES)])
    mkdirSync(join(OUT_DIR, folder), { recursive: true })
  const bibleXml = await fetchBibleXml(LANGUAGE)
  const browser = await chromium.launch()
  try {
    await renderPlayIcon(browser)
    await renderFeatureGraphic(browser)
    const server = await startServer()
    try {
      await renderScreenshots(browser, bibleXml)
    } finally {
      server.kill()
    }
    await takePhoneScenes(
      browser,
      Object.entries(DEVICES) as [PhoneDevice, BrowserContextOptions][],
      LANGUAGE,
      bibleXml,
      screenshot,
    )
  } finally {
    await browser.close()
  }
  process.stdout.write(`Store graphics: ${OUT_DIR}\n`)
}

await main()
