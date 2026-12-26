import { type Browser, expect, type Page, test } from '@playwright/test'

import { LandingServer } from './helpers/landing-page'
import { PublicAppServer } from './helpers/public-app'
import { LANDING_BUDGET } from './helpers/resource-budgets'

/**
 * What the landing page costs a visitor who only reads it (CH-266): its
 * hero's framed demo is ready, but the rest of the demo's library (11 MB,
 * and a minute of a core to seed) and its other pages wait until the visitor
 * reaches for the app; then they load. Served as the hub serves it: the
 * landing, with the web app (its /demo) behind it on one host. Weighed at
 * that host: it counts the workers' files too, and a file two frames share
 * once, as the browser's cache has it.
 */

const publicApp = new PublicAppServer()
const landing = new LandingServer(publicApp.url)

const SETTLE_MS = 30_000
const CPU_WINDOW_MS = 10_000
/** The demo's library past its first songs: the later songs and the Bibles. */
const isLibrary = (path: string) =>
  /default-songs\.later|default-bible/.test(path)

/** Megabytes the landing's host has sent so far: of every file, or of those `wanted`. */
const sentMb = (wanted: (path: string) => boolean = () => true) =>
  landing.sent
    .filter(({ path }) => wanted(path))
    .reduce((sum, { bytes }) => sum + bytes, 0) / 1e6

/** Keeps the page off GitHub and the live hub; a Playwright route would turn its cache off. */
async function blockOtherHosts(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setBlockedURLs', {
    urls: ['*://api.github.com/*', '*://hub.radiocrestin.ro/*'],
  })
}

/** CPU seconds of every renderer process (the page, its frames, their workers). */
async function rendererCpu(browser: Browser) {
  const cdp = await browser.newBrowserCDPSession()
  const { processInfo } = (await cdp.send('SystemInfo.getProcessInfo')) as {
    processInfo: Array<{ type: string; cpuTime: number }>
  }
  await cdp.detach()
  return processInfo
    .filter((process) => process.type === 'renderer')
    .reduce((sum, process) => sum + process.cpuTime, 0)
}

/** CPU % of one core the renderers use over the next CPU_WINDOW_MS. */
async function cpuPercent(browser: Browser, page: Page) {
  const before = await rendererCpu(browser)
  await page.waitForTimeout(CPU_WINDOW_MS)
  return (((await rendererCpu(browser)) - before) / CPU_WINDOW_MS) * 100_000
}

test.describe
  .serial('The landing page’s weight', () => {
    test.setTimeout(300_000)
    test.use({ storageState: { cookies: [], origins: [] } })

    test.beforeAll(async () => {
      // Two builds: the whole web app (a minute or more) and the landing.
      test.setTimeout(480_000)
      await publicApp.start()
      await landing.start()
    })

    test.afterAll(async () => {
      await landing.stop()
      await publicApp.stop()
    })

    test('a visitor who only reads it gets the demo ready without its library and other pages; reaching for the app loads them', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: 'en-US',
      })
      const page = await context.newPage()
      await blockOtherHosts(page)
      const core = await publicApp.chunkPath('router')
      const otherPages = await Promise.all(
        ['schedules', 'livestream', 'music'].map((name) =>
          publicApp.chunkPath(
            `src/routes/${name}/index.tsx?tsr-split=component`,
          ),
        ),
      )
      const isOtherPage = (path: string) => otherPages.includes(path)
      await page.goto(`${landing.url}/en/`)
      const scene = page.locator('[data-tour]')
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 150_000,
      })
      // What it loads in this time is the measure.
      await page.waitForTimeout(SETTLE_MS)
      const firstLoadMb = sentMb()
      const settledCpu = await cpuPercent(browser, page)
      test.info().annotations.push({
        type: 'reading',
        description: `first ${SETTLE_MS / 1000} s after ready: ${firstLoadMb.toFixed(2)} MB; then ${settledCpu.toFixed(1)} % of a core`,
      })
      expect(sentMb(isLibrary)).toBe(0)
      expect(sentMb(isOtherPage)).toBe(0)
      expect(firstLoadMb).toBeLessThan(LANDING_BUDGET.firstLoadMb)
      const coreMb = sentMb((path) => path === core)
      expect(coreMb).toBeGreaterThan(0)
      expect(coreMb).toBeLessThan(LANDING_BUDGET.appCoreMb)
      expect(settledCpu).toBeLessThan(LANDING_BUDGET.settledCpuPercent)

      // The pointer over the app's window: its library and pages come.
      const frame = await page.locator('.app-screen iframe').boundingBox()
      if (!frame) throw new Error('the app window has no frame')
      await page.mouse.move(
        frame.x + frame.width / 2,
        frame.y + frame.height / 2,
        { steps: 5 },
      )
      await expect.poll(() => sentMb(isLibrary)).toBeGreaterThan(0)
      await expect
        .poll(() => sentMb(isOtherPage), { timeout: 30_000 })
        .toBeGreaterThan(0)
      await context.close()
    })
  })
