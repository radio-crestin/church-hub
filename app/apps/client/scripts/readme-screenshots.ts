#!/usr/bin/env node
/**
 * Retakes the README screenshots (docs/screenshots/*.png) from a running test
 * server on a fresh database: the bundled song library and Bibles, plus a
 * small demo program, Marcaje and a presented song seeded here. No church data.
 *
 *   # a server on a fresh DB, e.g. on port 3199
 *   NODE_ENV=production CLIENT_DIST_PATH=apps/client/dist \
 *     DATABASE_PATH=<scratch>/app.db PORT=3199 bun run apps/server/src/index.ts
 *   # then, in app/apps/client, the README's shots
 *   SCREENSHOT_PORT=3199 node scripts/readme-screenshots.ts songs-list \
 *     control-room songs-view phone-songs song-editor schedule-song \
 *     livestream music control-room-settings mixing messages backup \
 *     settings bible live-translation
 *
 * Each run needs a fresh database: the demo it seeds edits a bundled song.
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
  chromium,
  type Locator,
  type Page,
} from '@playwright/test'

import {
  type Demo,
  json,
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
  device?: keyof typeof DEVICES
  /**
   * Where the operator clicks on it: its centre is saved, as a share of the
   * screen, in targets.json beside the shots (the landing's tour cursor).
   */
  target?: (page: Page) => Locator
  /** The time the screens' clocks show (hh:mm, today); the real time if left out. */
  at?: string
}

/** The seeded screen of a kind (`stage`, `livestream`, …). */
async function screenId(request: APIRequestContext, type: string) {
  const screens = await json<{ id: number; type: string }[]>(
    await request.get('/api/screens'),
  )
  const screen = screens.find((s) => s.type === type)
  if (!screen) throw new Error(`no ${type} screen: use a fresh database`)
  return screen.id
}

/** The program's first song live, as when the operator starts it. */
async function startProgram(request: APIRequestContext, demo: Demo) {
  await json(
    await request.post('/api/presentation/temporary-song', {
      data: {
        songId: demo.songIds[0],
        slideIndex: 0,
        scheduleId: demo.scheduleId,
        scheduleItemIndex: 0,
      },
    }),
  )
}

/**
 * The stage screen's "next slide" strip, off until someone turns it on, its
 * label in the shots' language.
 */
async function showNextSlideOnStage(request: APIRequestContext) {
  const id = await screenId(request, 'stage')
  const screen = await json<{ nextSlideConfig: object }>(
    await request.get(`/api/screens/${id}`),
  )
  const labelText = LANGUAGE === 'ro' ? 'Urmează:' : 'Next:'
  await json(
    await request.put(`/api/screens/${id}/next-slide-config`, {
      data: { config: { ...screen.nextSlideConfig, enabled: true, labelText } },
    }),
  )
}

/** Live translation set up for three languages; the key is a stand-in. */
async function setUpLiveTranslation(request: APIRequestContext) {
  const target = (language: string) => ({
    id: `demo-${language}`,
    targetLanguage: language,
    voiceName: 'alloy',
  })
  const response = await request.put('/api/live-translation/settings', {
    data: {
      engine: 'openai',
      outputModality: 'audio_text',
      sourceLanguage: 'ro',
      targets: ['en', 'hu', 'uk'].map(target),
      primaryTargetId: 'demo-en',
      openaiApiKey: 'sk-demo',
      geminiApiKey: '',
      inputDeviceId: null,
      outputDeviceId: null,
      outputMode: 'device',
    },
  })
  if (!response.ok()) throw new Error(`live translation → ${response.status()}`)
}

/** Mixing on the practice mixer, a pretend X32 with a small band. */
async function connectPracticeMixer(request: APIRequestContext) {
  await json(
    await request.post('/api/mixing/connect', { data: { kind: 'practice' } }),
  )
}

/** The worship team lead and the control room talking before the service. */
const CHAT = {
  en: [
    ['lead', 'Good morning! We are ready for the soundcheck.'],
    ['admin', 'Great, the program is up. Start with "Cât de mare ești Isus".'],
    ['lead', 'Can we sing it in D today instead of C?'],
    ['admin', 'Done: the key is changed for the band.'],
  ],
  ro: [
    ['lead', 'Bună dimineața! Suntem gata de proba de sunet.'],
    [
      'admin',
      'Super, programul e pregătit. Începem cu „Cât de mare ești Isus”.',
    ],
    ['lead', 'Putem s-o cântăm azi în Re în loc de Do?'],
    ['admin', 'Gata: tonalitatea e schimbată pentru formație.'],
  ],
} as const

/** A few messages in the church's first group, from the lead and from us. */
async function seedChat(browser: Browser, admin: APIRequestContext) {
  const users = await json<{ id: number; name: string }[]>(
    await admin.get('/api/auth/local-users'),
  )
  const leadUser = users.find((u) => /lider|lead/i.test(u.name))
  if (!leadUser) throw new Error('no worship team lead: use a fresh database')
  const leadContext = await browser.newContext({ baseURL: BASE_URL })
  const lead = leadContext.request
  await json(
    await lead.post('/api/auth/login', { data: { userId: leadUser.id } }),
  )
  const rooms = await json<{ id: number }[]>(await admin.get('/api/chat/rooms'))
  const lines = LANGUAGE === 'ro' ? CHAT.ro : CHAT.en
  for (const [who, text] of lines)
    await json(
      await (who === 'lead' ? lead : admin).post(
        `/api/chat/rooms/${rooms[0].id}/messages`,
        { data: { text } },
      ),
    )
  await leadContext.close()
}

/** Drags the page's first column divider right, so its titles show whole. */
async function widenFirstColumn(page: Page, by: number) {
  // The page's own divider, not the sidebar's resize handle.
  const box = await page
    .locator('[role="separator"]:not([data-testid="sidebar-resize-handle"])')
    .first()
    .boundingBox()
  if (!box) throw new Error('no column divider on the page')
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + by, y, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(500)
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
    name: 'schedule-song',
    take: (p, d) => open(p, `/schedules/${d.scheduleId}`),
  },
  { name: 'livestream', take: (p) => open(p, '/livestream') },
  {
    name: 'music',
    take: async (p) => {
      await open(p, '/music')
      await p.getByText('Sample Hymns').first().click()
      await p.waitForTimeout(1500)
    },
  },
  { name: 'control-room-settings', take: (p) => open(p, '/settings/screens') },
  // Mixing on the practice mixer, a strip's processing open below.
  {
    name: 'mixing',
    take: async (p) => {
      await connectPracticeMixer(p.request)
      await open(p, '/mixing')
      await p.getByText('Kick', { exact: true }).first().click()
      await p.waitForTimeout(2000)
    },
  },
  {
    name: 'messages',
    take: async (p) => {
      await seedChat(p.context().browser() as Browser, p.request)
      await open(p, '/chat')
    },
  },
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
  // The landing's church day (app/apps/landing, ServiceStory.tsx), each
  // clock at its chapter's hour.
  {
    name: 'program',
    device: 'window',
    at: '20:30',
    take: async (p, d) => {
      await json(await p.request.post('/api/presentation/stop'))
      await open(p, `/schedules/${d.scheduleId}`)
      await widenFirstColumn(p, 200)
    },
  },
  // A line of lyrics typed without diacritics finds its song (/songs opens
  // the live song when there is one).
  {
    name: 'songs-search',
    device: 'window',
    take: async (p) => {
      await json(await p.request.post('/api/presentation/stop'))
      await open(p, '/songs')
      await p
        .getByPlaceholder(/caută|search/i)
        .first()
        .fill('izbavitorul vietii')
      await p.waitForTimeout(1500)
    },
  },
  {
    name: 'control-room-live',
    device: 'window',
    at: '10:00',
    take: async (p, d) => {
      await startProgram(p.request, d)
      await open(p, '/present')
    },
  },
  {
    name: 'stage-screen',
    at: '10:10',
    take: async (p, d) => {
      await showNextSlideOnStage(p.request)
      // Its lyrics keep their diacritics, as Romanian is written.
      await present(p.request, d.songIds[2], 0)
      await open(p, `/screen/${await screenId(p.request, 'stage')}`)
    },
  },
  // The verse searched and on the screen.
  // The verse searched on the Bible page, after the program has stopped
  // (with it running, the page's search box never showed in this window).
  {
    name: 'bible-search',
    device: 'window',
    at: '10:30',
    take: async (p) => {
      await json(await p.request.post('/api/presentation/stop'))
      await showJohn316(p)
    },
  },
  {
    name: 'live-translation',
    device: 'window',
    at: '10:45',
    take: async (p) => {
      await setUpLiveTranslation(p.request)
      await open(p, '/live-translation')
    },
  },
  {
    name: 'livestream-scenes',
    device: 'window',
    at: '10:50',
    // The verse on, as the stream shows it: its scene is the current one.
    take: async (p) => {
      await json(await p.request.post('/api/presentation/stop'))
      await showJohn316(p)
      await open(p, '/livestream')
    },
  },
  // As a musician sees it on a phone.
  { name: 'songs-sung', device: 'phone', take: (p) => open(p, '/song-key') },
]

const DEVICES = {
  desktop: { viewport: VIEWPORT },
  laptop: { viewport: LAPTOP_VIEWPORT, deviceScaleFactor: 2 },
  window: { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2 },
  phone: { viewport: PHONE_VIEWPORT, deviceScaleFactor: 3, isMobile: true },
}

/** Today at hh:mm, on this computer's clock. */
function todayAt(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date
}

/**
 * A signed-in page on a device (its window and pixel density), its clock
 * stopped at `at` when given.
 */
async function openPage(
  browser: Browser,
  device: keyof typeof DEVICES,
  at: string | undefined,
) {
  const page = await newSignedInPage(
    browser,
    { theme: THEME, language: LANGUAGE },
    { baseURL: BASE_URL, ...DEVICES[device] },
  )
  if (at) await page.clock.setFixedTime(todayAt(at))
  // The church computer's window: the page itself, beside the sidebar's icons.
  if (device === 'window')
    await page.addInitScript(() =>
      localStorage.setItem('sidebar-collapsed', 'true'),
    )
  return page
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
  const pages = new Map<string, Page>()
  async function pageFor({ device = 'desktop', at }: Partial<Shot>) {
    const key = `${device} ${at ?? 'now'}`
    const page = pages.get(key) ?? (await openPage(browser, device, at))
    pages.set(key, page)
    return page
  }
  const demo = await seedDemo((await pageFor({})).request)
  for (const shot of SHOTS) {
    if (only.length && !only.includes(shot.name)) continue
    const page = await pageFor(shot)
    await shot.take(page, demo)
    await page.screenshot({ path: join(OUT_DIR, `${shot.name}.png`) })
    await saveTarget(page, shot)
    process.stdout.write(`✓ ${shot.name}\n`)
  }
  await browser.close()
}

await main()
