import {
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { LandingServer } from './helpers/landing-page'

/**
 * The landing page's split download button (app/apps/landing,
 * src/components/DownloadCta.tsx): its caret opens a menu of every installer
 * of the release (fixtures/landing-releases.json) and of every release on
 * GitHub, in the hero and in the closing download section. GitHub's API is
 * never reached.
 */

const RELEASES = 'https://github.com/radio-crestin/church-hub/releases'
const download = (tag: string, file: string) =>
  `${RELEASES}/download/${tag}/${file}`

/** Chrome on an Apple Silicon Mac: its client hints say `arm`. */
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

const landing = new LandingServer()

test.describe('Landing page download menu', () => {
  test.describe.configure({ mode: 'serial' })
  test.use({ storageState: { cookies: [], origins: [] } })

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    await landing.start()
  })
  test.afterAll(() => landing.stop())

  async function newVisitor(
    browser: Browser,
    viewport = { width: 1440, height: 900 },
  ): Promise<BrowserContext> {
    const context = await browser.newContext({
      userAgent: MAC_CHROME,
      viewport,
    })
    await context.addInitScript(() => {
      const hints = { platform: 'macOS', architecture: 'arm', bitness: '64' }
      Object.defineProperty(Navigator.prototype, 'userAgentData', {
        get: () => ({
          platform: 'macOS',
          mobile: false,
          brands: [],
          getHighEntropyValues: async () => hints,
        }),
      })
      // Romanian: the page at / keeps the visitor.
      Object.defineProperty(Navigator.prototype, 'languages', {
        get: () => ['ro-RO'],
      })
    })
    await context.route('https://api.github.com/**', (route) => route.abort())
    return context
  }

  async function open(
    browser: Browser,
    viewport?: { width: number; height: number },
  ): Promise<{ context: BrowserContext; page: Page }> {
    const context = await newVisitor(browser, viewport)
    const page = await context.newPage()
    await page.goto(`${landing.url}/`)
    // The visitor's system is known: the button names it.
    await expect(page.locator('[data-cta-label]').first()).toHaveText(
      'Descarcă pentru macOS (Apple Silicon)',
    )
    return { context, page }
  }

  const PLACES = {
    hero: (page: Page) => page.locator('[data-cta]').first(),
    'closing section': (page: Page) => page.locator('#download [data-cta]'),
  }

  const caretOf = (cta: Locator) =>
    cta.getByRole('button', { name: 'Alte sisteme' })
  const menuOf = (cta: Locator) =>
    cta.getByRole('menu', { name: 'Descarcă pentru alt sistem' })

  for (const [place, ctaOf] of Object.entries(PLACES)) {
    test(`in the ${place}, the caret lists each installer with its size, and every release`, async ({
      browser,
    }) => {
      const { context, page } = await open(browser)
      const cta = ctaOf(page)
      const caret = caretOf(cta)
      const menu = menuOf(cta)
      await expect(caret).toHaveAttribute('aria-expanded', 'false')
      await expect(menu).toBeHidden()

      await caret.click()
      await expect(menu).toBeVisible()
      await expect(caret).toHaveAttribute('aria-expanded', 'true')

      const item = (platform: string) =>
        menu.locator(`[data-cta-menu-item="${platform}"]`)
      const expected = [
        {
          platform: 'macos-arm64',
          name: 'macOS (Apple Silicon)',
          href: download('v9.9.1', 'church-hub-macos-arm64-v-9.9.1.dmg'),
          version: 'v9.9.1 · 59 MB',
        },
        {
          platform: 'macos-x64',
          name: 'macOS (Intel)',
          href: download('v9.9.1', 'church-hub-macos-x64-v-9.9.1.dmg'),
          version: 'v9.9.1 · 61 MB',
        },
        {
          platform: 'windows-x64',
          name: 'Windows (64 de biți)',
          href: download('v9.9.1', 'church-hub-windows-x64-v-9.9.1.exe'),
          version: 'v9.9.1 · 53 MB',
        },
        {
          platform: 'linux-x64',
          name: 'Linux (AppImage)',
          href: download('v9.9.2', 'church-hub-linux-x64-v-9.9.2.AppImage'),
          version: 'v9.9.2 · 91 MB',
        },
      ]
      for (const { platform, name, href, version } of expected) {
        await expect(item(platform), platform).toBeVisible()
        await expect(item(platform), platform).toHaveAttribute(
          'role',
          'menuitem',
        )
        await expect(item(platform), platform).toHaveAttribute('href', href)
        await expect(item(platform), platform).toContainText(name)
        await expect(
          item(platform).locator('[data-cta-menu-version]'),
          platform,
        ).toHaveText(version)
      }
      // Only Linux comes from a pre-release, and says so.
      await expect(
        item('linux-x64').locator('[data-cta-menu-test]'),
      ).toBeVisible()
      await expect(
        item('linux-x64').locator('[data-cta-menu-test]'),
      ).toContainText('versiune de test')
      await expect(
        item('windows-x64').locator('[data-cta-menu-test]'),
      ).toBeHidden()
      // No release builds for Windows on ARM: no entry for it.
      await expect(item('windows-arm64')).toBeHidden()

      // The visitor's own system is marked, and only it.
      await expect(item('macos-arm64')).toHaveAttribute('data-current', '')
      await expect(item('macos-arm64').getByText('Sistemul tău')).toBeVisible()
      await expect(item('macos-x64').getByText('Sistemul tău')).toBeHidden()
      await expect(menu.locator('[data-current]')).toHaveCount(1)

      await expect(
        menu.getByRole('menuitem', { name: 'Toate versiunile, pe GitHub' }),
      ).toHaveAttribute('href', RELEASES)
      await expect(menu.getByRole('menuitem')).toHaveCount(5)

      // The caret closes it again.
      await caret.click()
      await expect(menu).toBeHidden()
      await expect(caret).toHaveAttribute('aria-expanded', 'false')
      await context.close()
    })
  }

  test('works from the keyboard: Enter and the arrows open and move, Esc closes back to the caret', async ({
    browser,
  }) => {
    const { context, page } = await open(browser)
    const cta = PLACES.hero(page)
    const caret = caretOf(cta)
    const menu = menuOf(cta)
    const item = (platform: string) =>
      menu.locator(`[data-cta-menu-item="${platform}"]`)
    const allReleases = menu.getByRole('menuitem', {
      name: 'Toate versiunile, pe GitHub',
    })

    await caret.focus()
    await page.keyboard.press('Enter')
    await expect(menu).toBeVisible()
    await expect(item('macos-arm64')).toBeFocused()

    await page.keyboard.press('ArrowDown')
    await expect(item('macos-x64')).toBeFocused()
    await page.keyboard.press('End')
    await expect(allReleases).toBeFocused()
    // The arrows wrap around both ends.
    await page.keyboard.press('ArrowDown')
    await expect(item('macos-arm64')).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(allReleases).toBeFocused()
    await page.keyboard.press('Home')
    await expect(item('macos-arm64')).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(caret).toBeFocused()
    await expect(caret).toHaveAttribute('aria-expanded', 'false')

    // ArrowUp opens it on the last entry.
    await page.keyboard.press('ArrowUp')
    await expect(menu).toBeVisible()
    await expect(allReleases).toBeFocused()

    // Tab closes it and moves on.
    await page.keyboard.press('Tab')
    await expect(menu).toBeHidden()
    await expect(caret).not.toBeFocused()
    await context.close()
  })

  test('a click outside closes it; opening one menu closes the other', async ({
    browser,
  }) => {
    const { context, page } = await open(browser)
    const hero = PLACES.hero(page)
    const closing = PLACES['closing section'](page)

    await caretOf(hero).click()
    await expect(menuOf(hero)).toBeVisible()
    await page.getByRole('heading', { level: 1 }).click()
    await expect(menuOf(hero)).toBeHidden()
    await expect(caretOf(hero)).toHaveAttribute('aria-expanded', 'false')

    await caretOf(hero).click()
    await caretOf(closing).click()
    await expect(menuOf(closing)).toBeVisible()
    await expect(menuOf(hero)).toBeHidden()
    await context.close()
  })

  test('on a 360px phone the split button and its menu fit the screen', async ({
    browser,
  }) => {
    const { context, page } = await open(browser, { width: 360, height: 780 })
    for (const ctaOf of Object.values(PLACES)) {
      const cta = ctaOf(page)
      const caret = caretOf(cta)
      await caret.scrollIntoViewIfNeeded()
      await caret.click()
      const menu = menuOf(cta)
      await expect(menu).toBeVisible()
      const split = await cta.locator('[data-cta-split]').boundingBox()
      const list = await menu.boundingBox()
      if (!split || !list)
        throw new Error('the split button or its menu has no box')
      // The menu spans the button's width.
      expect(Math.abs(list.x - split.x)).toBeLessThan(1)
      expect(Math.abs(list.width - split.width)).toBeLessThan(1)

      const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter(
            (element) =>
              element.getBoundingClientRect().right > window.innerWidth + 0.5,
          )
          // Not the hidden, the scrolling code, nor a screen zoomed inside its clipping window.
          .filter(
            (element) =>
              !element.closest('[hidden], .hidden, code, .story-window'),
          )
          .map((element) => element.outerHTML.slice(0, 80)),
      )
      expect(overflowing).toEqual([])
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBe(0)
    await context.close()
  })
})
