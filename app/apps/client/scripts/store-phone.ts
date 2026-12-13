/**
 * The store screenshot of the phone app with no church computer: its first
 * screen. It runs the phone build (`build:phone`, served as its webview
 * loads it); nothing goes online.
 */
import type { Browser, BrowserContextOptions, Page } from '@playwright/test'

import type { StoreLanguage } from './store-songs.ts'
import { PhoneAppServer } from '../e2e/helpers/phone-app.ts'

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
  // Anything but the app stays offline.
  await context.route(
    (url) => !url.href.startsWith(phoneApp.url),
    (route) => route.abort('internetdisconnected'),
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
    name: '6-first-screen',
    take: async (page) => {
      await page.goto('/')
      await page.getByTestId('phone-start').waitFor()
      // The start-up page fades away over it.
      await page.locator('#loading-screen').waitFor({ state: 'detached' })
      await page.evaluate(() => document.fonts.ready)
    },
  },
]

/** Builds the phone app, takes its scenes on each device, and stops serving it. */
export async function takePhoneScenes(
  browser: Browser,
  devices: [PhoneDevice, BrowserContextOptions][],
  language: StoreLanguage,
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
