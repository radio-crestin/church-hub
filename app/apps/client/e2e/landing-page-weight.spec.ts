import { type Browser, expect, type Page, test } from '@playwright/test'

import { LandingServer } from './helpers/landing-page'
import { PublicAppServer } from './helpers/public-app'
import { LANDING_BUDGET } from './helpers/resource-budgets'

/**
 * What the landing page costs a visitor who only reads it (CH-266): its
 * hero's framed demo is ready, but the rest of the demo's library (11 MB,
 * and a minute of a core to seed) waits until the visitor reaches for the
 * app; then it fills in. Served as the hub serves it: the landing, with
 * the web app (its /demo) behind it on one host.
 */

const publicApp = new PublicAppServer()
const landing = new LandingServer(publicApp.url)

const SETTLE_MS = 30_000
const CPU_WINDOW_MS = 10_000
/** The demo's library past its first songs: the later songs and the Bibles. */
const LIBRARY = /default-songs\.later|default-bible/

/** Bytes over the wire for the page, its frames and their workers; library requests. */
function watchTraffic(page: Page) {
  let bytes = 0
  const library: string[] = []
  page.on('request', (request) => {
    if (LIBRARY.test(request.url())) library.push(request.url())
  })
  page.on('requestfinished', async (request) => {
    const sizes = await request.sizes().catch(() => null)
    if (sizes) bytes += sizes.responseBodySize + sizes.responseHeadersSize
  })
  return { mb: () => bytes / 1e6, library }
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

    test('a visitor who only reads it gets the demo ready without its library; reaching for the app fills it in', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: 'en-US',
      })
      await context.route('https://api.github.com/**', (route) => route.abort())
      const page = await context.newPage()
      const traffic = watchTraffic(page)
      await page.goto(`${landing.url}/en/`)
      const scene = page.locator('[data-tour]')
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 150_000,
      })
      // What it loads in this time is the measure.
      await page.waitForTimeout(SETTLE_MS)
      const firstLoadMb = traffic.mb()
      const settledCpu = await cpuPercent(browser, page)
      test.info().annotations.push({
        type: 'reading',
        description: `first ${SETTLE_MS / 1000} s after ready: ${firstLoadMb.toFixed(2)} MB; then ${settledCpu.toFixed(1)} % of a core`,
      })
      expect(traffic.library).toEqual([])
      expect(firstLoadMb).toBeLessThan(LANDING_BUDGET.firstLoadMb)
      expect(settledCpu).toBeLessThan(LANDING_BUDGET.settledCpuPercent)

      // The pointer over the app's window: its library comes.
      const frame = await page.locator('.app-screen iframe').boundingBox()
      if (!frame) throw new Error('the app window has no frame')
      await page.mouse.move(
        frame.x + frame.width / 2,
        frame.y + frame.height / 2,
        { steps: 5 },
      )
      await expect.poll(() => traffic.library.length).toBeGreaterThan(0)
      test.info().annotations.push({
        type: 'reached',
        description: `library requested once the pointer came over the app: ${traffic.library.length} files`,
      })
      await context.close()
    })
  })
