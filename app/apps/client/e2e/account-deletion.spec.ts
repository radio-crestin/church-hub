import { type Browser, expect, type Page, test } from '@playwright/test'

import { APPLE_SERVICES_ID, FakeApple } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import {
  appBaseOf,
  churchMenuName,
  openChurchMenu,
  showWebAppIn,
} from './helpers/web-sign-in'

/**
 * Deleting the Church Hub account from the web app: Settings › Church
 * Hub Cloud, signed in, ends with "Delete account", and so does the
 * account page (/account, the stores' deletion link), signing in first. The confirmation says
 * the churches it owns stay, without an owner; the same account signs in
 * with its provider again to confirm. Deleted, this browser is signed
 * out and forgets the churches it opened with the account, and the
 * church menu says so; Apple's grant is revoked. Another account
 * confirming deletes nothing, isn't left signed in, and Settings says
 * which account to sign in with. Apple, Google and the bucket are stood
 * in for.
 */

const RUN = Date.now()
const WRONG = {
  sub: `000123.e2e.wrong.${RUN}`,
  email: `wrong.${RUN}@example.com`,
}

const s3 = new FakeS3()
const apple = new FakeApple()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

async function newPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    locale: 'en-US',
  })
  return { context, page: await context.newPage() }
}

/** An Apple account owning a church of its own (founded on the backend). */
async function ownerWithChurch(label: string) {
  const account = {
    sub: `000123.e2e.${label}.${RUN}`,
    email: `${label}.${RUN}@example.com`,
  }
  const name = `E2E ${label} church ${RUN}`
  const founded = await fetch(`${service.url}/sync/member/churches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${mintOwnerTicket({ sub: `apple:${account.sub}`, email: account.email })}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      city: 'Iași',
      country: 'RO',
      userName: 'E2E Elder',
    }),
  })
  expect(founded.status).toBe(201)
  return { account, name }
}

/** Signs `account` in with Apple from the church menu (a guest's app in English); its only church opens, in English. */
async function signInWithApple(
  page: Page,
  account: { sub: string; email: string },
  church: string,
) {
  apple.account = account
  await page.goto(publicApp.url)
  await waitForApp(page)
  await showWebAppIn(page, 'en')
  const panel = await openChurchMenu(page)
  await panel.getByTestId('church-menu-sign-in-apple').click()
  await expect(churchMenuName(page)).toHaveText(church, { timeout: 150_000 })
  await waitForApp(page)
  // The church's own language setting (a new church's is Romanian).
  await showWebAppIn(page, 'en')
}

/** Settings › Church Hub Cloud of the church open here. */
async function openCloudSettings(page: Page) {
  await page.goto(`${publicApp.url}${appBaseOf(page)}/settings/cloud`)
  await waitForApp(page)
  const section = page.getByTestId('delete-account-section')
  await expect(section).toBeVisible({ timeout: 60_000 })
  return section
}

test.describe
  .serial('Deleting the account from the web app', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await apple.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...apple.serviceEnv,
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await apple.stop()
      await google.stop()
      await s3.stop()
    })

    test('an Apple account deletes itself: confirmed with Apple, signed out, its church forgotten here', async ({
      browser,
    }) => {
      const { account, name } = await ownerWithChurch('deleted')
      const { context, page } = await newPage(browser)
      await signInWithApple(page, account, name)

      const section = await openCloudSettings(page)
      await expect(section).toContainText(account.email)

      await page.getByTestId('delete-account').click()
      const dialog = page.getByTestId('delete-account-confirm')
      await expect(dialog).toContainText('Delete your account?')
      await expect(dialog).toContainText('You own 1 church')
      const revokedBefore = apple.revoked.length
      await dialog.getByRole('button', { name: 'Delete account' }).click()

      // Apple signs the same account in again; back in the app, signed out.
      const panel = page.getByTestId('church-menu-panel')
      await expect(panel).toBeVisible({ timeout: 150_000 })
      await expect(panel.getByTestId('church-menu-notice')).toHaveText(
        'Your account has been deleted. Your churches still have all their data.',
      )
      await expect(panel.getByTestId('church-menu-sign-in-apple')).toBeVisible()
      await expect(panel.getByTestId('church-menu-email')).toHaveCount(0)
      await expect(churchMenuName(page)).not.toHaveText(name)
      expect(new URL(page.url()).hash).toBe('')
      expect(apple.revoked.slice(revokedBefore)).toEqual([
        {
          token: expect.stringMatching(/^apple-refresh-/),
          hint: 'refresh_token',
          clientId: APPLE_SERVICES_ID,
        },
      ])

      // Signing the same Apple account in again finds no church.
      await panel.getByTestId('church-menu-sign-in-apple').click()
      const again = page.getByTestId('church-menu-panel')
      await expect(again.getByTestId('church-menu-email')).toHaveText(
        account.email,
        {
          timeout: 150_000,
        },
      )
      await expect(again.getByTestId('church-menu-church')).toHaveCount(0)
      await context.close()
    })

    test('another account confirming deletes nothing, is signed out, and Settings says why', async ({
      browser,
    }) => {
      const { account, name } = await ownerWithChurch('kept')
      const { context, page } = await newPage(browser)
      await signInWithApple(page, account, name)
      await openCloudSettings(page)

      apple.account = WRONG
      await page.getByTestId('delete-account').click()
      await page
        .getByTestId('delete-account-confirm')
        .getByRole('button', { name: 'Delete account' })
        .click()

      const failed = page.getByTestId('delete-account-failed')
      await expect(failed).toHaveText(
        `You signed in with a different account. Nothing was deleted. Sign in with ${account.email} and try again.`,
        { timeout: 150_000 },
      )
      // The church stays open on this device; nobody is signed in.
      await expect(churchMenuName(page)).toHaveText(name)
      const menu = await openChurchMenu(page)
      await expect(menu.getByTestId('church-menu-email')).toHaveCount(0)
      await expect(menu.getByTestId('church-menu-sign-in-apple')).toBeVisible()
      await context.close()
    })

    test('the account page (/account): signed out it signs in and comes back; signed in it deletes the account', async ({
      browser,
    }) => {
      const { account, name } = await ownerWithChurch('page')
      const { context, page } = await newPage(browser)
      await page.goto(`${publicApp.url}/account`)
      const accountPage = page.getByTestId('account-page')
      await expect(accountPage).toContainText(
        'Sign in to see your account or delete it.',
      )

      // One email is one account: Google signs the Apple account's email in.
      google.account = { sub: `google-page-${RUN}`, email: account.email }
      await accountPage.getByTestId('account-sign-in').click()
      await expect(page.getByTestId('account-email')).toHaveText(
        account.email,
        {
          timeout: 150_000,
        },
      )
      expect(new URL(page.url()).pathname).toBe('/account')

      await page.getByTestId('account-delete').click()
      const dialog = page.getByTestId('account-delete-confirm')
      await expect(dialog).toContainText('Delete your account?')
      await dialog.getByRole('button', { name: 'Delete account' }).click()

      // Back in the app (a guest's, in Romanian), its church menu says so.
      const panel = page.getByTestId('church-menu-panel')
      await expect(panel.getByTestId('church-menu-notice')).toHaveText(
        /^(Your account has been deleted\. Your churches still have all their data\.|Contul tău a fost șters\. Datele bisericilor tale s-au păstrat\.)$/,
        { timeout: 150_000 },
      )
      await expect(churchMenuName(page)).not.toHaveText(name)
      await context.close()
    })
  })
