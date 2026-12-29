import { expect, type Page } from '@playwright/test'

import { lanBaseUrl } from './lan-address'

/** The app runs on this page, its encrypted link to the computer open. */
export const appOpened = (page: Page) =>
  expect(page.locator('#loading-screen')).toBeHidden()

/** Says yes to the sign-in link this page opened, and waits for the app. */
async function confirmSignIn(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Sign in|Conectează-te)$/ }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/open-link'))
  await appOpened(page)
}

/**
 * Signs in a device on the church network by its account's link from before
 * the network was encrypted, as its camera opens it: the page asks, one tap
 * says yes. Waits for the app.
 */
export async function signInFromLan(page: Page, token: string): Promise<void> {
  await page.goto(`${lanBaseUrl()}/api/auth/user/${encodeURIComponent(token)}`)
  await confirmSignIn(page)
}

/** Opens an access link for the church network on a device there, and signs in. */
export async function openAccessLink(page: Page, link: string): Promise<void> {
  const { pathname, hash } = new URL(link)
  await page.goto(`${lanBaseUrl()}${pathname}${hash}`)
  await confirmSignIn(page)
}
