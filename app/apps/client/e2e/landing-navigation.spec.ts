import { type Browser, expect, type Page, test } from '@playwright/test'

import { LandingServer } from './helpers/landing-page'

/**
 * The landing page's header (app/apps/landing/src/components/SiteHeader.tsx,
 * src/client/navigation.ts): the Product and Resources dropdowns by mouse,
 * click and keyboard, the hairline once the page scrolls, and the menu that
 * replaces them on a phone.
 */

const REPO = 'https://github.com/radio-crestin/church-hub'
const landing = new LandingServer()

test.describe('Landing page navigation', () => {
  test.describe.configure({ mode: 'serial' })
  test.use({ storageState: { cookies: [], origins: [] } })

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    await landing.start()
  })
  test.afterAll(() => landing.stop())

  /**
   * The Romanian page, for a browser that prefers Romanian: no redirect.
   * `hasChurch`: the web app already knows this browser's church.
   */
  async function open(
    browser: Browser,
    viewport = { width: 1440, height: 900 },
    { hasChurch = false } = {},
  ): Promise<Page> {
    const context = await browser.newContext({ viewport })
    await context.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'languages', {
        get: () => ['ro-RO'],
      }),
    )
    if (hasChurch) {
      await context.addInitScript(() =>
        localStorage.setItem(
          'church-hub-church-bindings',
          JSON.stringify([{ slug: 'biserica-test' }]),
        ),
      )
    }
    await context.route('https://api.github.com/**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(`${landing.url}/`)
    return page
  }

  const productTrigger = (page: Page) =>
    page.getByRole('banner').getByRole('button', { name: 'Produs' })
  const productPanel = (page: Page) => page.locator('#nav-product')

  test('Product opens on hover and closes once the pointer leaves', async ({
    browser,
  }) => {
    const page = await open(browser)
    await expect(productPanel(page)).toBeHidden()
    await productTrigger(page).hover()
    await expect(productPanel(page)).toBeVisible()
    await expect(productTrigger(page)).toHaveAttribute('aria-expanded', 'true')
    // The pointer can travel down into the panel without it closing.
    await productPanel(page)
      .getByRole('link', { name: /^Biblia/ })
      .hover()
    await expect(productPanel(page)).toBeVisible()

    // Resting on Resources swaps one panel for the other.
    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Resurse' })
      .hover()
    await expect(page.locator('#nav-resources')).toBeVisible()
    await expect(productPanel(page)).toBeHidden()

    await page.mouse.move(700, 800)
    await expect(page.locator('#nav-resources')).toBeHidden()
    await page.context().close()
  })

  test('a click opens and closes Product; a click outside closes it', async ({
    browser,
  }) => {
    const page = await open(browser)
    await productTrigger(page).click()
    await expect(productPanel(page)).toBeVisible()
    await productTrigger(page).click()
    await expect(productPanel(page)).toBeHidden()

    await productTrigger(page).click()
    await expect(productPanel(page)).toBeVisible()
    await page.mouse.click(1200, 700)
    await expect(productPanel(page)).toBeHidden()
    await expect(productTrigger(page)).toHaveAttribute('aria-expanded', 'false')
    await page.context().close()
  })

  test('the keyboard opens Product, moves through it and Esc returns to the trigger', async ({
    browser,
  }) => {
    const page = await open(browser)
    const links = productPanel(page).getByRole('link')
    await productTrigger(page).focus()
    await page.keyboard.press('Enter')
    await expect(productPanel(page)).toBeVisible()
    await expect(links.first()).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(links.nth(1)).toBeFocused()
    await page.keyboard.press('End')
    await expect(links.last()).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(links.first()).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(productPanel(page)).toBeHidden()
    await expect(productTrigger(page)).toBeFocused()
    await expect(productTrigger(page)).toHaveAttribute('aria-expanded', 'false')

    // ArrowDown opens it too; tabbing past the last link closes it.
    await page.keyboard.press('ArrowDown')
    await expect(links.first()).toBeFocused()
    await links.last().focus()
    await page.keyboard.press('Tab')
    await expect(productPanel(page)).toBeHidden()
    await page.context().close()
  })

  test('each item links to its chapter, the church finder or GitHub', async ({
    browser,
  }) => {
    const page = await open(browser)
    await productTrigger(page).click()
    const product = productPanel(page)
    await expect(
      product.getByRole('link', { name: /^Cântări/ }),
    ).toHaveAttribute('href', '#story-songs')
    await expect(
      product.getByRole('link', { name: /^Biblia/ }),
    ).toHaveAttribute('href', '#story-bible')
    await expect(
      product.getByRole('link', { name: /^Pagina bisericii/ }),
    ).toHaveAttribute('href', '/login')

    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Resurse' })
      .click()
    const resources = page.locator('#nav-resources')
    await expect(
      resources.getByRole('link', { name: /^Vezi versiunile/ }),
    ).toHaveAttribute('href', `${REPO}/releases`)
    await expect(
      resources.getByRole('link', { name: /^GitHub/ }),
    ).toHaveAttribute('href', REPO)

    // Following a link on the page closes the panel.
    await resources.getByRole('link', { name: /^Întrebări/ }).click()
    await expect(page).toHaveURL(/#questions$/)
    await expect(resources).toBeHidden()
    await page.context().close()
  })

  test('a browser with a church opens the app instead of signing in', async ({
    browser,
  }) => {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const signedOut = await open(browser, viewport)
      const banner = signedOut.getByRole('banner')
      if (viewport.width < 1024) {
        await banner.getByRole('button', { name: 'Deschide meniul' }).click()
      }
      await expect(
        banner.getByRole('link', { name: 'Conectează-te' }),
      ).toHaveAttribute('href', '/login')
      await expect(
        banner.getByRole('link', { name: 'Deschide aplicația' }),
      ).toHaveCount(0)
      await signedOut.context().close()

      const withChurch = await open(browser, viewport, { hasChurch: true })
      const bar = withChurch.getByRole('banner')
      if (viewport.width < 1024) {
        await bar.getByRole('button', { name: 'Deschide meniul' }).click()
      }
      await expect(
        bar.getByRole('link', { name: 'Deschide aplicația' }),
      ).toHaveAttribute('href', '/present')
      await expect(
        bar.getByRole('link', { name: 'Conectează-te' }),
      ).toHaveCount(0)
      await withChurch.context().close()
    }
  })

  test('the bar gets its hairline once the page scrolls', async ({
    browser,
  }) => {
    const page = await open(browser)
    const header = page.getByRole('banner')
    await expect(header).not.toHaveAttribute('data-scrolled')
    await page.mouse.wheel(0, 800)
    await expect(header).toHaveAttribute('data-scrolled', '')
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(header).not.toHaveAttribute('data-scrolled')
    await page.context().close()
  })

  test('on a phone a menu holds both groups; Esc closes it', async ({
    browser,
  }) => {
    const page = await open(browser, { width: 390, height: 844 })
    const banner = page.getByRole('banner')
    await expect(banner.getByRole('button', { name: 'Produs' })).toBeHidden()
    const menuButton = banner.getByRole('button', { name: 'Deschide meniul' })
    await menuButton.click()

    const menu = page.locator('#site-menu')
    await expect(menu).toBeVisible()
    await expect(
      banner.getByRole('button', { name: 'Închide meniul' }),
    ).toHaveAttribute('aria-expanded', 'true')
    await expect(menu.getByRole('list', { name: 'Produs' })).toBeVisible()
    await expect(menu.getByRole('list', { name: 'Resurse' })).toBeVisible()
    await expect(menu.getByRole('link', { name: /^Cântări/ })).toBeFocused()
    await expect(
      menu.getByRole('link', { name: 'Conectează-te' }),
    ).toHaveAttribute('href', '/login')
    // The page under it stays put.
    expect(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).overflow,
      ),
    ).toBe('hidden')

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(menuButton).toBeFocused()
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false')

    // A link inside closes it.
    await menuButton.click()
    await menu.getByRole('link', { name: /^Începe aici/ }).click()
    await expect(page).toHaveURL(/#get-started$/)
    await expect(menu).toBeHidden()
    await page.context().close()
  })

  test('nothing is wider than a 360px window with the menu open', async ({
    browser,
  }) => {
    const page = await open(browser, { width: 360, height: 780 })
    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Deschide meniul' })
      .click()
    await expect(page.locator('#site-menu')).toBeVisible()
    const overflowing = await page.evaluate(() =>
      [...document.querySelectorAll('#site-menu, #site-menu *, header *')]
        .filter(
          (element) =>
            element.getBoundingClientRect().right > window.innerWidth + 0.5,
        )
        .map((element) => element.outerHTML.slice(0, 80)),
    )
    expect(overflowing).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBe(0)
    await page.context().close()
  })
})
