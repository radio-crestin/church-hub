import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { LandingServer } from './helpers/landing-page'
import { PublicAppServer } from './helpers/public-app'

/**
 * The hero's real app (app/apps/landing/src/client/demo.ts): on a wide
 * screen the app's window is the web app's demo (/demo) and the church's
 * screen what it projects (/demo/screen), loaded in the background, the
 * video tour a click away; on a phone the tour plays and "Try the app" is a
 * link to the whole demo. Served as the hub serves them: the landing, with
 * the web app behind it on the same host.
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
  for (const host of ['api.github.com', 'hub.radiocrestin.ro']) {
    await context.route(`https://${host}/**`, (route) => route.abort())
  }
  const page = await context.newPage()
  const violations: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) {
      violations.push(message.text())
    }
  })
  await page.goto(`${landing.url}/en/`)
  return { context, page, violations }
}

/**
 * A real pointer click on `target`, in the app window's frame. The frame is
 * scaled down (a CSS transform), which Chromium hit-tests through but
 * Playwright's own click misplaces: aim through the scale.
 */
async function clickInWindow(page: Page, target: Locator) {
  const frameBox = await page.locator('.app-screen iframe').boundingBox()
  if (!frameBox) throw new Error('the app window has no frame')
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

    test('on a wide screen the real app is what the visitor meets: loaded in the background, the church’s screen following it, the video tour a click away', async ({
      browser,
    }) => {
      const { context, page, violations } = await visit(browser, {
        width: 1440,
        height: 900,
      })
      const scene = page.locator('[data-tour]')
      // It loads by itself, the view it opens on standing in meanwhile.
      await expect(scene).toHaveAttribute('data-mode', 'app')
      await expect(page.locator('[data-demo-caption="loading"]')).toBeVisible()
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 150_000,
      })
      await expect(page.locator('[data-demo-caption="ready"]')).toBeVisible()
      const screen = page.frameLocator('.projection-screen iframe')
      await expect(screen.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })

      // Next, in the app's window: the church's screen moves with it.
      await scene.scrollIntoViewIfNeeded()
      await clickInWindow(
        page,
        demoFrame(page)
          .getByRole('button', { name: 'Next', exact: true })
          .first(),
      )
      await expect(screen.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })

      // The video tour instead: it plays, the app waiting underneath.
      await page.getByRole('button', { name: 'Watch the video tour' }).click()
      await expect(scene).toHaveAttribute('data-mode', 'tour')
      await expect(scene).toHaveAttribute('data-state', 'playing')
      await expect(
        page.locator('.tour-caption-row[data-step][data-active]'),
      ).toContainText('1/8')
      await expect(page.locator('iframe')).toHaveCount(2)

      // The button the pointer finds over the app brings it back as it was.
      const app = scene.locator('.app-screen')
      const tryHere = app.locator('.app-try')
      await app.hover()
      await expect(tryHere).toHaveCSS('opacity', '1')
      await expect(tryHere).toContainText('Try the app')
      await tryHere.locator('[data-demo-try]').click()
      await expect(scene).toHaveAttribute('data-mode', 'app')
      await expect(scene).toHaveAttribute('data-live', 'ready')
      await expect(screen.getByText(SECOND_SLIDE).last()).toBeVisible()
      await expect(page.locator('iframe')).toHaveCount(2)

      // So does the player's link.
      await page.getByRole('button', { name: 'Watch the video tour' }).click()
      await page.getByRole('link', { name: 'Try the app' }).click()
      await expect(scene).toHaveAttribute('data-mode', 'app')

      expect(violations).toEqual([])
      await context.close()
    })
  })
