import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'

/**
 * Settings is a row of the sidebar's list, right below Mixer (CH-422), with
 * nothing between them: Mixer's pages are its tabs (CH-428). So it is collapsed
 * to icons, in the phone's menu, and wherever the church put Mixer. It is there
 * once, only for who may open it (default-accounts.spec.ts), and opens in a
 * window of its own from the pages' right-click menu.
 */

const settingsOf = (page: Page) => page.getByTestId('sidebar-link-settings')

/** The list's rows from top to bottom as they are drawn. */
const rowsDrawn = (page: Page) =>
  page
    .getByTestId('sidebar-pages')
    .locator('a')
    .evaluateAll((links) =>
      links
        .filter((link) => link.getClientRects().length > 0)
        .sort(
          (a, b) =>
            a.getBoundingClientRect().top - b.getBoundingClientRect().top,
        )
        .map((link) => link.getAttribute('data-testid')),
    )

async function expectRightBelowMixer(page: Page) {
  await expect
    .poll(async () => {
      const rows = await rowsDrawn(page)
      return rows.slice(rows.indexOf('sidebar-link-mixing')).slice(0, 2)
    })
    .toEqual(['sidebar-link-mixing', 'sidebar-link-settings'])
  await expect(
    page.getByTestId('main-sidebar').locator('a[href^="/settings"]'),
  ).toHaveCount(1)
}

/** The page shown; Songs adds its own search to its address as it settles. */
const placeOf = (page: Page) => new URL(page.url()).pathname

/** The window that `act` opens. */
async function windowFrom(page: Page, act: () => Promise<void>) {
  const [opened] = await Promise.all([page.waitForEvent('popup'), act()])
  return opened
}

test.describe('Settings’ place in the sidebar', () => {
  test.beforeEach(({ page }) => setAppLanguage(page, 'en'))

  test('is right below Mixer, with its name, and is marked while open', async ({
    page,
  }) => {
    await page.goto('/songs')
    await expectRightBelowMixer(page)
    await expect(settingsOf(page)).toHaveAccessibleName('Settings')
    await expect(settingsOf(page).locator('svg')).toBeVisible()
    await settingsOf(page).click()
    await expect(page).toHaveURL(/\/settings\//)
    await expect(settingsOf(page)).toHaveClass(/bg-selected/)
  })

  test('is right below Mixer with the sidebar collapsed to icons', async ({
    page,
  }) => {
    await page.goto('/songs')
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expectRightBelowMixer(page)
    await expect(settingsOf(page)).toHaveAttribute('data-tooltip', 'Settings')
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('is right below Mixer in the menu', async ({ page }) => {
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      await expectRightBelowMixer(page)
      await settingsOf(page).tap()
      await expect(page).toHaveURL(/\/settings/)
    })

    test('holding it opens its menu, with no window to open, and follows nothing', async ({
      page,
    }) => {
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      const row = settingsOf(page)
      await row.scrollIntoViewIfNeeded()
      const box = (await row.boundingBox())!
      const touch = {
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        clientX: box.x + 40,
        clientY: box.y + box.height / 2,
      }
      await row.dispatchEvent('pointerdown', touch)
      await expect(page.getByTestId('sidebar-menu-customize')).toBeVisible()
      await expect(page.getByTestId('sidebar-menu-open-in-window')).toHaveCount(
        0,
      )
      await row.dispatchEvent('pointerup', touch)
      await row.dispatchEvent('click')
      expect(placeOf(page)).toBe('/songs')
    })
  })

  test('follows Mixer, leaves the church’s order as it was, and pages move past it', async ({
    page,
    request,
  }) => {
    const original = await readSidebar(request)
    const ids = ['schedules', 'mixing', 'songs', 'bible']
    try {
      await writeSidebar(
        request,
        JSON.stringify({
          version: 2,
          items: ids.map((id, order) => ({
            id,
            type: 'builtin',
            builtinId: id,
            isVisible: true,
            order,
            group: 'library',
            settings: { shortcuts: [], focusSearchOnNavigate: false },
          })),
        }),
      )
      await page.goto('/bible')
      const resources = page
        .getByTestId('main-sidebar')
        .getByRole('region', { name: 'Resources' })
        .locator('[data-testid^="sidebar-link-"]')
      const order = () =>
        resources.evaluateAll((links) =>
          links.map((el) => el.getAttribute('data-testid')!.slice(13)),
        )
      await expect
        .poll(async () => (await order()).slice(0, 5))
        .toEqual(['schedules', 'mixing', 'settings', 'songs', 'bible'])

      await page.getByTestId('sidebar-link-songs').click({ button: 'right' })
      await page.getByTestId('sidebar-menu-move-up').click()
      await expect
        .poll(async () => (await order()).slice(0, 5))
        .toEqual(['schedules', 'songs', 'mixing', 'settings', 'bible'])

      // Settings itself can't be moved or hidden.
      await settingsOf(page).click({ button: 'right' })
      await expect(
        page.getByTestId('sidebar-menu-open-in-window'),
      ).toBeVisible()
      await expect(page.getByTestId('sidebar-menu-hide')).toHaveCount(0)
      await expect(page.getByTestId('sidebar-menu-move-up')).toHaveCount(0)
    } finally {
      await writeSidebar(request, original)
    }
  })

  test('opens in a window without the sidebar from its menu, by mouse or keys, now or on every press', async ({
    page,
    request,
  }) => {
    const original = await readSidebar(request)
    const saved = async () =>
      (JSON.parse(await readSidebar(request)).alwaysInWindow ?? []) as string[]
    const always = page.getByTestId('sidebar-menu-always-in-window')
    const menu = page.getByTestId('sidebar-context-menu')
    try {
      await page.goto('/songs')
      await settingsOf(page).focus()
      await page.keyboard.press('Shift+F10')
      await expect(
        page.getByTestId('sidebar-menu-open-in-window'),
      ).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(settingsOf(page)).toBeFocused()

      await settingsOf(page).click({ button: 'right' })
      const opened = await windowFrom(page, () =>
        page.getByTestId('sidebar-menu-open-in-window').click(),
      )
      await expect(opened).toHaveURL(/\/settings\/[a-z-]+/)
      await expect(
        opened.locator('a[href*="/settings/sidebar"]').first(),
      ).toBeVisible()
      await expect(opened.getByTestId('main-sidebar')).toHaveCount(0)
      await opened.close()

      await settingsOf(page).click({ button: 'right' })
      await always.click()
      await expect.poll(saved).toContain('settings')
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      const again = await windowFrom(page, () => settingsOf(page).click())
      await again.close()
      expect(placeOf(page)).toBe('/songs')

      await settingsOf(page).click({ button: 'right' })
      await expect(always).toHaveAttribute('aria-checked', 'true')
      await always.click()
      await expect.poll(saved).not.toContain('settings')
    } finally {
      await writeSidebar(request, original)
    }
  })
})
