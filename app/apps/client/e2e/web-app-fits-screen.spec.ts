import {
  type Browser,
  type BrowserContextOptions,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * The web app fits the screen it is shown on: the page itself never
 * scrolls, only its own areas do. On a phone the page's header and the
 * bars at the bottom keep their place while the content scrolls between
 * them, the bars paint behind the home indicator, the More drawer's list
 * reaches down to it, and the window ends
 * above the on-screen keyboard. On a large screen the song page opens
 * with its preview hidden, the slides and the side panels sharing its
 * width, until the operator shows it, a choice kept on this device.
 */

const publicApp = new PublicAppServer()

/** An iPhone notch's and home indicator's insets, as Safari reports them. */
const IPHONE_INSETS = { top: 47, bottom: 34, left: 0, right: 0 }

/** A device profile for a context: Playwright's, run in this project's browser. */
function profile(name: keyof typeof devices): BrowserContextOptions {
  const { defaultBrowserType: _browser, ...options } = devices[name]
  return options
}

const PHONES = [
  {
    name: 'an iPhone',
    options: { ...profile('iPhone 13'), viewport: { width: 390, height: 844 } },
    insets: IPHONE_INSETS,
  },
  { name: 'an Android phone', options: profile('Pixel 7'), insets: null },
]

async function openAsGuest(
  browser: Browser,
  options: BrowserContextOptions,
  path: string,
) {
  const context = await browser.newContext(options)
  await context.addInitScript(() => {
    localStorage.setItem('church-hub:usage-data-answer', 'declined')
  })
  const page = await context.newPage()
  await page.goto(`${publicApp.url}${path}`)
  await waitForApp(page)
  return { context, page }
}

/** How far the document itself can scroll, on its root and its body. */
function documentOverflow(page: Page) {
  return page.evaluate(() => {
    const { documentElement: html, body } = document
    return {
      html: html.scrollHeight - html.clientHeight,
      body: body.scrollHeight - body.clientHeight,
    }
  })
}

async function topOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox()
  return box?.y ?? Number.NaN
}

async function widthOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox()
  return box?.width ?? 0
}

async function createSong(page: Page): Promise<number> {
  const created = await pageApi(page, 'POST', '/api/songs', {
    title: `E2E Fits The Screen ${Date.now()}`,
    slides: [
      { content: '<p>First slide</p>', sortOrder: 0 },
      { content: '<p>Second slide</p>', sortOrder: 1 },
    ],
  })
  expect(created.status).toBe(201)
  return (created.json?.data as { id: number }).id
}

test.describe
  .serial('The web app fits the screen', () => {
    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    for (const phone of PHONES) {
      test(`on ${phone.name}, only the content scrolls, between a still header and the bars`, async ({
        browser,
      }) => {
        test.setTimeout(240_000)
        const context = await browser.newContext(phone.options)
        await context.addInitScript(() => {
          localStorage.setItem('church-hub:usage-data-answer', 'declined')
        })
        const page = await context.newPage()
        if (phone.insets) {
          const cdp = await context.newCDPSession(page)
          await cdp.send('Emulation.setSafeAreaInsetsOverride', {
            insets: phone.insets,
          })
        }
        await page.goto(`${publicApp.url}/songs`)
        await waitForApp(page)
        await expect(page.getByTestId('mobile-tab-bar')).toBeVisible()
        await expect(page.getByTestId('page-header')).toBeVisible()
        expect(await documentOverflow(page)).toEqual({ html: 0, body: 0 })

        const viewportHeight = page.viewportSize()?.height ?? 0
        const tabBar = await page.getByTestId('mobile-tab-bar').boundingBox()
        // Above the home indicator, its strip painted in the bar's colour.
        const bottomInset = phone.insets?.bottom ?? 0
        expect(Math.round((tabBar?.y ?? 0) + (tabBar?.height ?? 0))).toBe(
          viewportHeight - bottomInset,
        )
        const bars = page.getByTestId('mobile-tab-bar').locator('xpath=../..')
        await expect(bars).toHaveCSS('padding-bottom', `${bottomInset}px`)
        // The header clears the status bar.
        const headerTop = await topOf(page, 'page-header')
        expect(headerTop).toBeGreaterThanOrEqual(phone.insets?.top ?? 0)

        // Scrolled: the content moves, the header and the bars stay.
        const tabBarTop = await topOf(page, 'mobile-tab-bar')
        await page.locator('[data-page-scroll]').hover()
        await page.mouse.wheel(0, 1200)
        await expect
          .poll(() =>
            page
              .locator('[data-page-scroll]')
              .evaluate((area) => area.scrollTop),
          )
          .toBeGreaterThan(200)
        expect(await documentOverflow(page)).toEqual({ html: 0, body: 0 })
        expect(await page.evaluate(() => window.scrollY)).toBe(0)
        // A stuck header sits at the top of the scrolling area.
        expect(await topOf(page, 'page-header')).toBeLessThanOrEqual(headerTop)
        const stuckTop = await topOf(page, 'page-header')
        await page.mouse.wheel(0, 600)
        await page.waitForTimeout(300)
        expect(await topOf(page, 'page-header')).toBe(stuckTop)
        expect(await topOf(page, 'mobile-tab-bar')).toBe(tabBarTop)
        // The tabs under it stop below it, not behind it.
        const header = await page.getByTestId('page-header').boundingBox()
        expect(await topOf(page, 'workspace-pinned')).toBeGreaterThanOrEqual(
          Math.floor((header?.y ?? 0) + (header?.height ?? 0)),
        )

        // The More drawer's list reaches down to the home indicator, its
        // Install row (where this browser can install) inside it.
        await page.getByTestId('mobile-tab-more').click()
        const drawerList = page.getByTestId('main-sidebar').locator('nav')
        await expect(drawerList).toBeInViewport()
        const list = await drawerList.boundingBox()
        expect(Math.round((list?.y ?? 0) + (list?.height ?? 0))).toBe(
          viewportHeight - bottomInset,
        )
        const install = page.getByTestId('install-app')
        if (await install.count()) {
          await install.scrollIntoViewIfNeeded()
          const row = await install.boundingBox()
          expect((row?.y ?? 0) + (row?.height ?? 0)).toBeLessThanOrEqual(
            viewportHeight - bottomInset,
          )
        }
        expect(await documentOverflow(page)).toEqual({ html: 0, body: 0 })
        await context.close()
      })
    }

    test('on a phone, the window ends above the on-screen keyboard', async ({
      browser,
    }) => {
      test.setTimeout(240_000)
      const { context, page } = await openAsGuest(
        browser,
        PHONES[0].options,
        '/songs',
      )
      await expect(page.getByTestId('mobile-tab-bar')).toBeVisible()
      const viewportHeight = page.viewportSize()?.height ?? 0
      const KEYBOARD = 300

      // What a phone's browser does for its keyboard: only the visual
      // viewport shrinks, never the window.
      await page.evaluate((keyboard) => {
        const viewport = window.visualViewport as VisualViewport
        Object.defineProperty(viewport, 'height', {
          configurable: true,
          get: () => window.innerHeight - keyboard,
        })
        viewport.dispatchEvent(new Event('resize'))
      }, KEYBOARD)
      await expect
        .poll(
          async () => (await page.locator('.app-shell').boundingBox())?.height,
        )
        .toBe(viewportHeight - KEYBOARD)
      const tabBar = await page.getByTestId('mobile-tab-bar').boundingBox()
      expect(Math.round((tabBar?.y ?? 0) + (tabBar?.height ?? 0))).toBe(
        viewportHeight - KEYBOARD,
      )
      expect(await documentOverflow(page)).toEqual({ html: 0, body: 0 })

      // Closed again, the window takes the whole screen back.
      await page.evaluate(() => {
        const viewport = window.visualViewport as VisualViewport
        Reflect.deleteProperty(viewport, 'height')
        viewport.dispatchEvent(new Event('resize'))
      })
      await expect
        .poll(
          async () => (await page.locator('.app-shell').boundingBox())?.height,
        )
        .toBe(viewportHeight)
      await context.close()
    })

    test('on a large screen, the song page opens with its preview hidden, until it is shown', async ({
      browser,
    }) => {
      test.setTimeout(240_000)
      const { context, page } = await openAsGuest(
        browser,
        { viewport: { width: 1440, height: 900 } },
        '/songs',
      )
      const songId = await createSong(page)
      await page.goto(`${publicApp.url}/songs/${songId}`)
      await expect(page.getByTestId('workspace-panel-slides')).toBeVisible({
        timeout: 30_000,
      })
      expect(await documentOverflow(page)).toEqual({ html: 0, body: 0 })

      const toggle = page.getByTestId('workspace-preview-column-toggle')
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expect(toggle).toHaveAccessibleName(/show preview|afișează/i)
      expect(await widthOf(page, 'workspace-panel-control')).toBeLessThan(1)
      // Its width is shared by the slides and the side panels alike.
      const slides = await widthOf(page, 'workspace-panel-slides')
      const side = await widthOf(page, 'workspace-panel-bookmarks')
      expect(slides).toBeGreaterThan(500)
      expect(Math.abs(slides - side)).toBeLessThan(40)
      // The button is the divider's, in the gap between the two panels, and
      // shows a panel opening: never a slide arrow beside the counter.
      const gapStart = await page
        .getByTestId('workspace-panel-slides')
        .boundingBox()
      const gapEnd = await page
        .getByTestId('workspace-panel-bookmarks')
        .boundingBox()
      const button = await toggle.boundingBox()
      const centre = (button?.x ?? 0) + (button?.width ?? 0) / 2
      expect(centre).toBeGreaterThan(
        (gapStart?.x ?? 0) + (gapStart?.width ?? 0),
      )
      expect(centre).toBeLessThan(gapEnd?.x ?? 0)
      await expect(toggle.locator('svg.lucide-panel-left-open')).toHaveCount(1)
      await expect(toggle.locator('svg[class*="chevron"]')).toHaveCount(0)

      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await expect(toggle).toHaveAccessibleName(/hide preview|ascunde/i)
      await expect(toggle.locator('svg.lucide-panel-left-close')).toHaveCount(1)
      await expect
        .poll(() => widthOf(page, 'workspace-panel-control'))
        .toBeGreaterThan(400)
      expect(await widthOf(page, 'workspace-panel-slides')).toBeLessThan(slides)
      expect(await widthOf(page, 'workspace-panel-bookmarks')).toBeLessThan(
        side,
      )

      // Shown, it stays shown on this device.
      await page.reload()
      await waitForApp(page)
      await expect(page.getByTestId('workspace-panel-slides')).toBeVisible({
        timeout: 30_000,
      })
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      expect(await widthOf(page, 'workspace-panel-control')).toBeGreaterThan(
        400,
      )

      // Hidden again from the same button.
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expect
        .poll(() => widthOf(page, 'workspace-panel-control'))
        .toBeLessThan(1)
      await pageApi(page, 'DELETE', `/api/songs/${songId}`)
      await context.close()
    })
  })
