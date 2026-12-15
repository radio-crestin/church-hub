import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Settings is a gear beside the notifications bell in the sidebar's header,
 * not a row under the pages; it is selected on every settings page, and it
 * is there collapsed and in the phone's menu drawer. Who is signed in has
 * its own section at the bottom, above Collapse.
 */

const sidebarOf = (page: Page) => page.getByTestId('main-sidebar')
const gearOf = (page: Page) => page.getByTestId('sidebar-link-settings')

test.describe('The Settings gear on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'ro')
  })

  test('sits beside the bell and opens Settings, expanded and collapsed', async ({
    page,
  }) => {
    await page.goto('/songs')
    const gear = gearOf(page)
    const bell = page.getByTestId('sidebar-notifications-bell')
    await expect(gear).toHaveAccessibleName('Setări')
    await expect(gear).toHaveAttribute('title', 'Setări')

    // Beside the bell, its size, above the pages; no Settings row is left.
    const [gearBox, bellBox] = await Promise.all([
      gear.boundingBox(),
      bell.boundingBox(),
    ])
    expect(gearBox?.width).toBe(bellBox?.width)
    expect(gearBox?.height).toBe(bellBox?.height)
    expect(Math.abs((gearBox?.y ?? 0) - (bellBox?.y ?? 0))).toBeLessThan(2)
    await expect(
      sidebarOf(page).locator('nav').getByRole('link', { name: 'Setări' }),
    ).toHaveCount(0)

    await expect(gear).not.toHaveAttribute('aria-current', 'page')
    await gear.click()
    await expect(page).toHaveURL(/\/settings(\/|$)/)
    await expect(gear).toHaveAttribute('aria-current', 'page')

    // Selected on a settings sub-page too.
    await page.goto('/settings/sidebar')
    await expect(gear).toHaveAttribute('aria-current', 'page')

    // Collapsed to icons, the gear stays and still opens Settings.
    await page.goto('/songs')
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'true')
    await expect(gear).toBeVisible()
    await gear.click()
    await expect(page).toHaveURL(/\/settings(\/|$)/)
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'false')
  })

  test('the account has its own section, above Collapse', async ({ page }) => {
    await page.goto('/songs')
    const account = page.getByTestId('sidebar-account-section')
    const collapse = page.getByTestId('sidebar-collapse-toggle')
    await expect(account).toBeVisible()
    // Its own section: outside the pages' list, with a hairline above it.
    await expect(
      sidebarOf(page).locator('nav [data-testid="sidebar-account-section"]'),
    ).toHaveCount(0)
    await expect(account).toHaveCSS('border-top-width', '1px')
    const [accountBox, collapseBox] = await Promise.all([
      account.boundingBox(),
      collapse.boundingBox(),
    ])
    expect(accountBox?.y ?? 0).toBeLessThan(collapseBox?.y ?? 0)
  })
})

test.describe('The Settings gear on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('is in the menu drawer and opens Settings', async ({ page }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/songs')
    await page.getByTestId('phone-menu-button').tap()
    await expect(sidebarOf(page)).toHaveAttribute('data-open', 'true')
    const gear = gearOf(page)
    await expect(gear).toBeInViewport()
    await gear.tap()
    await expect(page).toHaveURL(/\/settings(\/|$)/)
    await expect(sidebarOf(page)).toHaveAttribute('data-open', 'false')
  })
})
