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

    test('the framed demo starts without taking the keyboard, which its frame would refuse; opened on its own it still does', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: 'en-US',
        reducedMotion: 'reduce',
      })
      await context.route('https://api.github.com/**', (route) => route.abort())
      // Every focus the demo's frames ask for is noted.
      await context.addInitScript(() => {
        if (window.parent === window) return
        if (!window.location.pathname.startsWith('/demo')) return
        const asked: string[] = []
        Object.assign(window, { demoFocusAsked: asked })
        const focus = HTMLElement.prototype.focus
        HTMLElement.prototype.focus = function (options) {
          asked.push(this.outerHTML.slice(0, 120))
          return focus.call(this, options)
        }
      })
      const page = await context.newPage()
      const focusViolations: string[] = []
      page.on('console', (message) => {
        if (/focus-without-user-activation/i.test(message.text())) {
          focusViolations.push(message.text())
        }
      })
      // Read through the protocol, not Playwright's own evaluation: that runs
      // as a user gesture, after which the browser lets the frames focus and
      // would log nothing to refuse.
      const cdp = await context.newCDPSession(page)
      const read = async (expression: string) =>
        (
          await cdp.send('Runtime.evaluate', {
            expression,
            returnByValue: true,
          })
        ).result.value
      await page.goto(`${landing.url}/en/`)
      await expect
        .poll(
          () => read(`document.querySelector('[data-tour]')?.dataset.live`),
          { timeout: 150_000 },
        )
        .toBe('ready')
      await expect
        .poll(
          () =>
            read(
              `!!document.querySelector('.projection-screen iframe')?.contentDocument?.body?.innerText.includes(${JSON.stringify(FIRST_SLIDE)})`,
            ),
          { timeout: 60_000 },
        )
        .toBe(true)

      // Nothing in the app's window or the screen took the keyboard on its
      // own (the song's live slide, the screen, a closed dialog's search),
      // and the browser had nothing to refuse.
      expect(
        await read(
          `[...document.querySelectorAll('iframe')].flatMap((frame) => frame.contentWindow.demoFocusAsked ?? [])`,
        ),
      ).toEqual([])
      expect(focusViolations).toEqual([])

      // Opened on its own, the demo still hands the keyboard to the live slide.
      await page.goto(`${landing.url}/demo?lang=en`)
      await expect(page.getByTestId('song-slide-0')).toBeFocused({
        timeout: 150_000,
      })
      await context.close()
    })

    test('the church’s screen opens in a tab of its own, in step with its landing tab’s app and no other, back after a reload, closed with it', async ({
      browser,
    }) => {
      test.setTimeout(480_000)
      const { context, page, violations } = await visit(browser, {
        width: 1440,
        height: 900,
      })
      const scene = page.locator('[data-tour]')
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 150_000,
      })
      const heroScreen = page.frameLocator('.projection-screen iframe')
      await expect(heroScreen.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })

      // The screen says, under the pointer, that it opens in a new tab.
      const openScreen = page.locator('[data-demo-open-screen]')
      await expect(openScreen).toHaveAttribute('target', '_blank')
      await openScreen.hover()
      await expect(openScreen.locator('.screen-open-hint')).toHaveCSS(
        'opacity',
        '1',
      )
      await expect(openScreen).toHaveAccessibleName(
        'Open the screen in a new tab',
      )
      const session = new URL(
        (await openScreen.getAttribute('href')) ?? '',
        landing.url,
      ).searchParams.get('session')
      expect(session).toBeTruthy()

      // Clicked: a new tab, on the slide the hero's screen shows.
      const opening = context.waitForEvent('page')
      await openScreen.click()
      const tab = await opening
      expect(new URL(tab.url()).pathname).toBe('/demo/screen')
      await expect(tab.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })

      // Next in the hero's app: both screens move together.
      await scene.scrollIntoViewIfNeeded()
      await clickInWindow(
        page,
        demoFrame(page)
          .getByRole('button', { name: 'Next', exact: true })
          .first(),
      )
      await expect(heroScreen.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })
      await expect(tab.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })

      // Hidden (Esc), then shown again (Enter): both clear, both come back.
      await page.keyboard.press('Escape')
      await expect(heroScreen.getByText(SECOND_SLIDE)).toHaveCount(0, {
        timeout: 15_000,
      })
      await expect(tab.getByText(SECOND_SLIDE)).toHaveCount(0, {
        timeout: 15_000,
      })
      await page.keyboard.press('Enter')
      await expect(heroScreen.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })
      await expect(tab.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })

      // A second landing tab: a demo and a session of its own. Its screen,
      // opened from the keyboard, shows its slides, never the first's, and
      // hiding it there leaves the first tab's screen as it is.
      const other = await context.newPage()
      await other.goto(`${landing.url}/en/`)
      await expect(other.locator('[data-tour]')).toHaveAttribute(
        'data-live',
        'ready',
        { timeout: 150_000 },
      )
      const otherOpen = other.locator('[data-demo-open-screen]')
      expect(
        new URL(
          (await otherOpen.getAttribute('href')) ?? '',
          landing.url,
        ).searchParams.get('session'),
      ).not.toBe(session)
      const otherOpening = context.waitForEvent('page')
      await otherOpen.focus()
      await other.keyboard.press('Enter')
      const otherTab = await otherOpening
      await expect(otherTab.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })
      await expect(otherTab.getByText(SECOND_SLIDE)).toHaveCount(0)
      await expect(tab.getByText(SECOND_SLIDE).last()).toBeVisible()
      await expect(tab.getByText(FIRST_SLIDE)).toHaveCount(0)
      await other.locator('[data-tour]').scrollIntoViewIfNeeded()
      await clickInWindow(
        other,
        demoFrame(other)
          .getByRole('button', { name: 'Next', exact: true })
          .first(),
      )
      await expect(otherTab.getByText(SECOND_SLIDE).last()).toBeVisible({
        timeout: 15_000,
      })
      await other.keyboard.press('Escape')
      await expect(otherTab.getByText(SECOND_SLIDE)).toHaveCount(0, {
        timeout: 15_000,
      })
      await expect(tab.getByText(SECOND_SLIDE).last()).toBeVisible()
      await other.close()
      await otherTab.close()

      // The landing tab reloaded: the same session, a fresh demo, and the
      // screen's tab on it.
      await page.reload()
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 150_000,
      })
      expect(
        new URL(
          (await openScreen.getAttribute('href')) ?? '',
          landing.url,
        ).searchParams.get('session'),
      ).toBe(session)
      await expect(tab.getByText(FIRST_SLIDE).last()).toBeVisible({
        timeout: 60_000,
      })

      // The landing tab closed: the screen's tab says so.
      expect(violations).toEqual([])
      await page.close()
      await expect(tab.getByText('The demo was closed')).toBeVisible({
        timeout: 15_000,
      })
      await context.close()
    })

    test('someone who uses the web app, its service worker installed, still gets the landing and its demo', async ({
      browser,
    }) => {
      const { context, page, violations } = await visit(browser, {
        width: 1440,
        height: 900,
      })
      await page.goto(`${landing.url}/present`)
      await waitForApp(page)
      await page.waitForFunction(
        () => navigator.serviceWorker.controller !== null,
        null,
        { timeout: 120_000 },
      )

      // The web app's own (its test build's church PC is unreachable) are
      // not the landing's: count from here.
      violations.length = 0
      // A link with a query (a newsletter's) still opens the landing.
      await page.goto(`${landing.url}/en/?utm_source=newsletter`)
      const scene = page.locator('[data-tour]')
      await expect(scene).toBeVisible()

      // The demo's /demo?lang=en comes from the network, which lets the
      // landing frame it; the worker's page of the app forbids framing.
      await expect(scene).toHaveAttribute('data-live', 'ready', {
        timeout: 150_000,
      })
      expect(violations).toEqual([])
      await context.close()
    })

    test('on a phone it is a link to the whole demo, and the hero fits 360px', async ({
      browser,
    }) => {
      const { context, page, violations, demoRequests } = await visit(browser, {
        width: 360,
        height: 780,
      })
      // The tour plays; nothing of the app loads on a phone.
      await page.waitForLoadState('networkidle')
      await expect(page.locator('[data-tour]')).toHaveAttribute(
        'data-mode',
        'tour',
      )
      expect(demoRequests).toEqual([])
      const tryIt = page.getByRole('link', { name: 'Try the app' })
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
