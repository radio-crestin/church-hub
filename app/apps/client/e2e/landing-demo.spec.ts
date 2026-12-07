import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { LandingServer } from './helpers/landing-page'
import { PublicAppServer } from './helpers/public-app'
import { waitForApp } from './helpers/web-app'

/**
 * The hero's "Try it yourself" (app/apps/landing/src/client/demo.ts): on a
 * wide screen the laptop becomes the web app's demo (/demo) and the church's
 * screen what it projects (/demo/screen), loaded only when the visitor asks;
 * on a phone it is a link to the whole demo. Served as the hub serves them:
 * the landing, with the web app behind it on the same host.
 */

const publicApp = new PublicAppServer()
const landing = new LandingServer(publicApp.url)

const FIRST_SLIDE = 'Cât de mare ești Isus, cât ești Tu de frumos!'
const SECOND_SLIDE = 'Serafimii laude Îți cântă-n cor,'

/** A visitor in English, GitHub unreachable, every CSP violation noted. */
async function visit(
  browser: Browser,
  viewport: { width: number; height: number },
) {
  const context = await browser.newContext({
    viewport,
    locale: 'en-US',
    reducedMotion: 'reduce',
  })
  await context.route('https://api.github.com/**', (route) => route.abort())
  const page = await context.newPage()
  const violations: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) {
      violations.push(message.text())
    }
  })
  const demoRequests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/demo')) {
      demoRequests.push(request.url())
    }
  })
  await page.goto(`${landing.url}/en/`)
  return { context, page, violations, demoRequests }
}

/**
 * A real pointer click on `target`, in the laptop's frame. The frame is
 * scaled down (a CSS transform), which Chromium hit-tests through but
 * Playwright's own click misplaces: aim through the scale.
 */
async function clickInLaptop(page: Page, target: Locator) {
  const frameBox = await page.locator('.laptop-screen iframe').boundingBox()
  if (!frameBox) throw new Error('the laptop has no frame')
  const point = await target.evaluate((element) => {
    const box = element.getBoundingClientRect()
    return {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      width: window.innerWidth,
    }
  })
  const scale = frameBox.width / point.width
  await page.mouse.click(
    frameBox.x + point.x * scale,
    frameBox.y + point.y * scale,
  )
}

function demoFrame(page: Page) {
  const frame = page.frame({ url: (url) => url.pathname === '/demo' })
  if (!frame) throw new Error('no /demo frame')
  return frame
}

test.describe
  .serial('The landing page’s live demo', () => {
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

    test('on a wide screen the laptop becomes the real app on request, and the church’s screen follows it', async ({
      browser,
    }) => {
      const { context, page, violations, demoRequests } = await visit(browser, {
        width: 1440,
        height: 900,
      })
      const scene = page.locator('[data-tour]')
      await scene.scrollIntoViewIfNeeded()
      // Nothing of the demo's 15 MB until the visitor asks.
      await expect(page.locator('iframe')).toHaveCount(0)
      expect(demoRequests).toEqual([])

      await page.getByRole('link', { name: 'Try it yourself' }).click()
      await expect(scene).toHaveAttribute('data-live', /loading|booting/)
      await expect(scene).toHaveAttribute('data-state', 'paused')
      await expect(page.locator('[data-demo-caption="loading"]')).toBeVisible()

      await waitForApp(demoFrame(page))
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 30_000,
      })
      await expect(page.locator('[data-demo-caption="ready"]')).toBeVisible()
      const screen = page.frameLocator('.projection-screen iframe')
      await expect(screen.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })

      // Next, in the app on the laptop: the church's screen moves with it.
      await clickInLaptop(
        page,
        demoFrame(page)
          .getByRole('button', { name: 'Next', exact: true })
          .first(),
      )
      await expect(screen.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })

      // Back to the tour: the frames go, the tour's step is back.
      await page.getByRole('link', { name: 'Back to the tour' }).click()
      await expect(page.locator('iframe')).toHaveCount(0)
      await expect(scene).not.toHaveAttribute('data-live')
      await expect(
        page.locator('.tour-caption-row[data-step][data-active]'),
      ).toBeVisible()

      expect(violations).toEqual([])
      await context.close()
    })

    test('on a phone it is a link to the whole demo, and the hero fits 360px', async ({
      browser,
    }) => {
      const { context, page, violations } = await visit(browser, {
        width: 360,
        height: 780,
      })
      const tryIt = page.getByRole('link', { name: 'Try it yourself' })
      await expect(tryIt).toHaveAttribute('href', '/demo?lang=en')
      await tryIt.scrollIntoViewIfNeeded()
      await expect(tryIt).toBeInViewport()
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true)

      await tryIt.click()
      await expect(page).toHaveURL(/\/demo\?lang=en$/)
      await expect(page.locator('iframe')).toHaveCount(0)
      expect(violations).toEqual([])
      await context.close()
    })
  })
