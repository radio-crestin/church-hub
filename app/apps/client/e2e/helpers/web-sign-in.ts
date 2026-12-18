import { expect, type Locator, type Page } from '@playwright/test'

import { pageApi, waitForApp } from './web-app'

/**
 * The web app's sign-in, from the church menu at the sidebar's foot
 * (features/public-app/components/church-menu). `?signin` goes straight to
 * Google (stood in for by FakeGoogle, whose `account` signs in); back in
 * the app, the account's only church opens on a browser with none, else
 * the app starts with its church menu open on the account's churches.
 */

/**
 * The web app shown in `lang`: its saved language (a guest's and a new
 * church's is Romanian), then reloaded. The church menu, open by itself
 * after a sign-in, is closed by the reload.
 */
export async function showWebAppIn(page: Page, lang: 'en' | 'ro') {
  const saved = await pageApi(page, 'POST', '/api/settings/app_settings', {
    key: 'language',
    value: lang,
  })
  expect(saved.status).toBe(200)
  await page.reload()
  await waitForApp(page)
}

/** Signs in on the web app at `appUrl`, and waits for the app it lands in. */
export async function signInOnWeb(page: Page, appUrl: string): Promise<void> {
  await page.goto(`${appUrl}/present?signin`)
  await expect(page.getByTestId('church-menu')).toBeAttached({
    timeout: 150_000,
  })
  await waitForApp(page)
}

/** The church menu's panel (a popover, or a phone's bottom sheet), opened. */
export async function openChurchMenu(page: Page): Promise<Locator> {
  const panel = page.getByTestId('church-menu-panel')
  if (await panel.isVisible()) return panel
  const trigger = page.getByTestId('church-menu')
  const onScreen = await trigger.evaluate((element) => {
    const box = element.getBoundingClientRect()
    return box.right > 0 && box.left < window.innerWidth
  })
  if (!onScreen) {
    // A phone: the sidebar is a drawer, behind the menu button.
    await page.getByTestId('phone-menu-button').click()
    await expect(trigger).toBeInViewport()
    // Settled: the drawer has stopped sliding in.
    await expect
      .poll(async () => {
        const before = (await trigger.boundingBox())?.x
        await page.waitForTimeout(100)
        return before === (await trigger.boundingBox())?.x
      })
      .toBe(true)
  }
  await trigger.click()
  await expect(panel).toBeVisible()
  return panel
}

/** The church the app has open, as the church menu's trigger names it. */
export const churchMenuName = (page: Page) =>
  page.getByTestId('church-menu-name')

/** Opens `church` from the church menu, and waits for its app. */
export async function openFromChurchMenu(page: Page, church: string) {
  const panel = await openChurchMenu(page)
  await panel
    .getByTestId('church-menu-church')
    .filter({ hasText: church })
    .click()
  await expect(churchMenuName(page)).toHaveText(church, { timeout: 150_000 })
  await waitForApp(page)
}

/**
 * Signs in and has `church` open: it opens by itself when it is the
 * account's only one, else it is picked from the church menu.
 */
export async function signInAndOpen(
  page: Page,
  appUrl: string,
  church: string,
) {
  await signInOnWeb(page, appUrl)
  if ((await churchMenuName(page).textContent()) === church) return
  await openFromChurchMenu(page, church)
}

/** The app's base in the page's address (`/<slug>`, or `` for a church with none). */
export function appBaseOf(page: Page): string {
  const path = new URL(page.url()).pathname
  const at = path.search(
    /\/(present|songs|bible|schedules|dashboard|settings|admin)(\/|$)/,
  )
  return at > 0 ? path.slice(0, at) : ''
}

/**
 * Leaves the church open in `page` from Settings › Church Hub Cloud
 * (`This device`), confirming (the confirmation names `church` when
 * given), and waits for the app it opens next.
 */
export async function leaveChurch(page: Page, church?: string) {
  const origin = new URL(page.url()).origin
  await page.goto(`${origin}${appBaseOf(page)}/settings/cloud`)
  await waitForApp(page)
  await page.getByTestId('leave-church').click()
  const dialog = page.locator('dialog[open]')
  if (church) await expect(dialog).toContainText(church)
  await dialog
    .getByRole('button', {
      name: /^(Remove from this device|Scoate de pe acest dispozitiv)$/,
    })
    .click()
  await waitForApp(page)
}
