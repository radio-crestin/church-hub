/**
 * The store screenshots of the phone app with no church computer: its
 * first screen, and browsing the songs and the Bible read only. They run
 * the phone build (`build:phone`, served as its webview loads it), whose
 * public library the hub would serve holds the made-up songs here, and
 * whose Bible is the public-domain one given. Nothing else goes online.
 */
import { buildLibrary } from '@church-hub/song-formats'
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Page,
} from '@playwright/test'

import { openSongXml, STORE_SONGS, type StoreLanguage } from './store-songs.ts'
import { PhoneAppServer } from '../e2e/helpers/phone-app.ts'
import { PUBLIC_LIBRARY } from '../src/features/phone-browse/service/publicLibrarySource.ts'
import { RADIO_CRESTIN_BIBLES } from '../src/features/phone-browse/service/radioCrestinBible.ts'

/** Each store's device, as its webview names itself: the first screen shows only there. */
export const PHONE_USER_AGENTS = {
  'google-play/phone':
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  'app-store/iphone-6.9':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  'app-store/ipad-13':
    'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
}

export type PhoneDevice = keyof typeof PHONE_USER_AGENTS

const CORS = { 'Access-Control-Allow-Origin': '*' }

/** The public library on the hub, holding the made-up songs. */
async function routePublicLibrary(
  context: BrowserContext,
  language: StoreLanguage,
) {
  const { manifest, shards } = await buildLibrary(
    {
      sourceId: PUBLIC_LIBRARY.sourceId,
      name: PUBLIC_LIBRARY.name,
      categoryName: PUBLIC_LIBRARY.name,
      listed: true,
      publisher: PUBLIC_LIBRARY.name,
    },
    STORE_SONGS[language].map((song, index) => ({
      id: `store-song-${index}`,
      title: song.title,
      xml: openSongXml(song),
      lyrics: song.sections.flatMap(([, lines]) => lines),
    })),
  )
  const folder = PUBLIC_LIBRARY.manifestUrl.replace(/manifest\.json$/, '')
  await context.route(`${folder}**`, (route) => {
    const path = route.request().url().slice(folder.length)
    if (path === 'manifest.json')
      return route.fulfill({ json: manifest, headers: CORS })
    const shard = shards.get(path)
    if (!shard) return route.fulfill({ status: 404, headers: CORS })
    return route.fulfill({ body: Buffer.from(shard), headers: CORS })
  })
}

/**
 * The phone app, never paired, behind Tauri's bridge answering nothing, in
 * the light theme it keeps once it has shown one (a fresh install starts
 * dark: index.html's default).
 */
async function openPhoneApp(
  browser: Browser,
  phoneApp: PhoneAppServer,
  options: BrowserContextOptions,
  language: StoreLanguage,
  bibleXml: string,
): Promise<Page> {
  const context = await browser.newContext({
    ...options,
    baseURL: phoneApp.url,
    locale: language,
    colorScheme: 'light',
  })
  await context.addInitScript(() => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: 'main' },
          currentWebview: { windowLabel: 'main', label: 'main' },
        },
        transformCallback: () => 0,
        unregisterCallback: () => undefined,
        convertFileSrc: (path: string) => path,
        invoke: async () => null,
      },
    })
    localStorage.setItem('church-hub-theme', 'light')
  })
  // The last route added answers first: anything but the app, the library
  // and the Bible stays offline.
  await context.route(
    (url) => !url.href.startsWith(phoneApp.url),
    (route) => route.abort('internetdisconnected'),
  )
  await routePublicLibrary(context, language)
  await context.route(`**/${RADIO_CRESTIN_BIBLES[language].file}`, (route) =>
    route.fulfill({ body: bibleXml, contentType: 'text/plain', headers: CORS }),
  )
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  return page
}

interface PhoneScene {
  name: string
  take: (page: Page) => Promise<void>
}

const PHONE_SCENES: PhoneScene[] = [
  {
    name: '7-first-screen',
    take: async (page) => {
      await page.goto('/')
      await page.getByTestId('phone-start').waitFor()
      // The start-up page fades away over it.
      await page.locator('#loading-screen').waitFor({ state: 'detached' })
      await page.evaluate(() => document.fonts.ready)
    },
  },
  {
    name: '6-browse',
    take: async (page) => {
      await page.getByTestId('phone-start-browse').click()
      await page.getByTestId('church-song').first().waitFor()
      await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
      await page.waitForTimeout(500)
    },
  },
]

/** Builds the phone app, takes its scenes on each device, and stops serving it. */
export async function takePhoneScenes(
  browser: Browser,
  devices: [PhoneDevice, BrowserContextOptions][],
  language: StoreLanguage,
  bibleXml: string,
  screenshot: (page: Page, device: PhoneDevice, name: string) => Promise<void>,
) {
  const phoneApp = new PhoneAppServer()
  await phoneApp.start()
  try {
    for (const [device, options] of devices) {
      const page = await openPhoneApp(
        browser,
        phoneApp,
        { ...options, userAgent: PHONE_USER_AGENTS[device] },
        language,
        bibleXml,
      )
      for (const scene of PHONE_SCENES) {
        await scene.take(page)
        await screenshot(page, device, scene.name)
      }
      await page.context().close()
    }
  } finally {
    await phoneApp.stop()
  }
}
