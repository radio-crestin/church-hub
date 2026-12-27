import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'

/**
 * Settings is a row of the sidebar's list, right below Mixing (CH-422), and
 * below Mixing's views while they are open; collapsed to icons, in the phone's menu, and wherever
 * the church put Mixing. It is there once, and only for who may open it
 * (default-accounts.spec.ts).
 */

const VIEWS = [
  'mixer',
  'service',
  'console',
  'recordings',
  'rooms',
  'stream',
  'settings',
  'agents',
]

const settingsOf = (page: Page) => page.getByTestId('sidebar-link-settings')

/** The list's rows from top to bottom as they are drawn, Mixing's open views too. */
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

/** Mixing's row, its views if they are open, then Settings. */
async function expectRightBelowMixing(page: Page, viewsOpen: boolean) {
  await expect
    .poll(async () => {
      const rows = await rowsDrawn(page)
      return rows.slice(
        rows.indexOf('sidebar-link-mixing') + 1,
        rows.indexOf('sidebar-link-settings') + 1,
      )
    })
    .toEqual([
      ...(viewsOpen ? VIEWS.map((v) => `sidebar-mixing-view-${v}`) : []),
      'sidebar-link-settings',
    ])
  await expect(
    page.getByTestId('main-sidebar').locator('a[href^="/settings"]'),
  ).toHaveCount(1)
}

async function expectBelowMixingOpenOrClosed(page: Page) {
  const toggle = page.getByTestId('sidebar-submenu-toggle')
  await expectRightBelowMixing(page, false)
  await toggle.click()
  await expect(page.locator('[data-submenu-row]').first()).toBeVisible()
  await expectRightBelowMixing(page, true)
  await toggle.click()
  await expectRightBelowMixing(page, false)
}

test.describe('Settings’ place in the sidebar', () => {
  test.beforeEach(({ page }) => setAppLanguage(page, 'en'))

  test('is right below Mixing, with its name, and is marked while open', async ({
    page,
  }) => {
    await page.goto('/songs')
    await expectBelowMixingOpenOrClosed(page)
    await expect(settingsOf(page)).toHaveAccessibleName('Settings')
    await expect(settingsOf(page).locator('svg')).toBeVisible()
    await settingsOf(page).click()
    await expect(page).toHaveURL(/\/settings\//)
    await expect(settingsOf(page)).toHaveClass(/bg-selected/)
  })

  test('is right below Mixing with the sidebar collapsed to icons', async ({
    page,
  }) => {
    await page.goto('/songs')
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expectBelowMixingOpenOrClosed(page)
    await expect(settingsOf(page)).toHaveAttribute('data-tooltip', 'Settings')
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('is right below Mixing in the menu', async ({ page }) => {
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      await expectBelowMixingOpenOrClosed(page)
      await settingsOf(page).tap()
      await expect(page).toHaveURL(/\/settings/)
    })
  })

  test('follows Mixing, leaves the church’s order as it was, and pages move past it', async ({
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
})
