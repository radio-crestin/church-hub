import { randomUUID } from 'node:crypto'
import { type Browser, devices, expect, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'

/**
 * The web app keeps its sign-in: after Google once, /login shows the
 * account's churches on every later visit, a browser that has a church
 * offers to open it (or switch), and "Sign out" ends it. A Church Hub
 * super admin signed in there reaches the admin panel without signing in
 * again, moves through its sidebar, and comes back to the web app still
 * signed in; the panel's sign-out signs the web app out too. Against the
 * self-hosted backend, Google and the bucket stood in for.
 */

const ADMIN = { sub: 'google-ws-admin', email: 'ws.admin@example.com' }
const OWNER = { sub: 'google-ws-owner', email: 'ws.owner@example.com' }
const MEMBER = { sub: 'google-ws-member', email: 'ws.member@example.com' }
const NOBODY = { sub: 'google-ws-nobody', email: 'ws.nobody@example.com' }
const RUN = Date.now()
const CHURCH = `E2E Bethel ${RUN}`
const SECTIONS = [
  'overview',
  'churches',
  'libraries',
  'curation',
  'backups',
  'audit',
]

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** The admin panel's bucket (backups and its audit log), as the backend is given it. */
const backupEnv = (endpoint: string) => ({
  BACKUP_SECRET: 'e2e-ws-backup-secret',
  BACKUP_KEY_SECRET: 'e2e-ws-backup-key-secret',
  BACKUP_S3_ENDPOINT: endpoint,
  BACKUP_S3_BUCKET: 'church-hub-backups',
  BACKUP_S3_REGION: 'us-east-1',
  BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
  BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
})

async function call(path: string, init: RequestInit & { token?: string }) {
  const response = await fetch(`${service.url}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.token && { Authorization: `Bearer ${init.token}` }),
      ...init.headers,
    },
  })
  const body = await response.json()
  expect(response.ok, `${path}: ${JSON.stringify(body)}`).toBe(true)
  return body
}

const user = (name: string, data: Record<string, unknown>) => {
  const uuid = randomUUID()
  const now = Math.floor(Date.now() / 1000)
  return {
    type: 'user',
    uuid,
    op: 'upsert',
    author: null,
    baseVersion: 0,
    data: {
      uuid,
      name,
      isActive: 1,
      isSuperAdmin: 0,
      roleUuid: null,
      email: '',
      permissions: ['songs.view'],
      createdAt: now,
      updatedAt: now,
      ...data,
    },
  }
}

/** A browser on the web app's sign-in page (a phone: the sidebar must fold). */
async function onLogin(browser: Browser) {
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-US',
  })
  const page = await context.newPage()
  await page.goto(`${publicApp.url}/login`)
  return { context, page }
}

/** Google, the first time. */
async function signInWithGoogle(
  page: import('@playwright/test').Page,
  account: typeof ADMIN,
) {
  google.account = account
  await page.getByTestId('web-sign-in').click()
  await expect(page.getByTestId('web-sign-out')).toBeVisible()
  await expect(page.locator('main')).toContainText(account.email)
}

test.describe
  .serial('The web app keeps its sign-in, shared with the admin panel', () => {
    test.setTimeout(240_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ...backupEnv(s3.endpoint),
        ALLOWED_ORIGINS: publicApp.url,
        ADMIN_EMAILS: ADMIN.email,
        PUBLIC_BASE_URL: service.url,
        ADMIN_PUBLIC_BASE: service.url,
        WEB_APP_URL: `${publicApp.url}/login`,
      })
      await publicApp.start()
      const registered = await call('/sync/churches', {
        method: 'POST',
        body: JSON.stringify({
          name: CHURCH,
          ownerTicket: mintOwnerTicket(OWNER),
        }),
      })
      await call(`/sync/churches/${registered.churchId}/changes`, {
        method: 'POST',
        token: registered.serverToken,
        body: JSON.stringify({
          changes: [
            user('E2E Pastor', { isSuperAdmin: 1, permissions: [] }),
            user('E2E Usher', { email: MEMBER.email }),
          ],
        }),
      })
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('signed in once, /login shows the churches on every visit; Sign out ends it', async ({
      browser,
    }) => {
      const { context, page } = await onLogin(browser)
      await signInWithGoogle(page, MEMBER)
      await expect(page.getByTestId('web-sign-in-church')).toContainText(CHURCH)

      // Later visits: no Google (the stand-in would now answer as someone else).
      google.account = NOBODY
      for (let visit = 0; visit < 2; visit++) {
        await page.goto(`${publicApp.url}/login`)
        await expect(page.getByTestId('web-sign-in-church')).toContainText(
          CHURCH,
        )
        await expect(page.getByTestId('web-signed-in-as')).toContainText(
          MEMBER.email,
        )
        await expect(page.getByTestId('web-sign-in')).toHaveCount(0)
      }
      // Nothing of the sign-in is readable by the page's scripts.
      const stored = await page.evaluate(() =>
        JSON.stringify({
          ...localStorage,
          ...sessionStorage,
          cookie: document.cookie,
        }),
      )
      expect(stored).not.toMatch(/ch[oaw][s_]/)

      await page.getByTestId('web-sign-out').click()
      await expect(page.getByTestId('web-sign-in')).toBeVisible()
      await page.goto(`${publicApp.url}/login`)
      await expect(page.getByTestId('web-sign-in')).toBeVisible()
      await context.close()
    })

    test('a browser with a church offers to open it, or switch', async ({
      browser,
    }) => {
      const { context, page } = await onLogin(browser)
      await signInWithGoogle(page, MEMBER)
      await page.getByTestId('web-sign-in-church').click()
      await waitForApp(page)
      // The app's own page (it routes on by permissions), never the site's root.
      expect(new URL(page.url()).pathname).not.toMatch(/^\/(login)?$/)

      await page.goto(`${publicApp.url}/login`)
      await expect(page.getByTestId('web-open-church')).toHaveText(
        `Open ${CHURCH}`,
      )
      await page.getByTestId('web-switch-church').click()
      await expect(page.getByTestId('web-sign-in-church')).toContainText(CHURCH)

      await page.goto(`${publicApp.url}/login`)
      await page.getByTestId('web-open-church').click()
      await waitForApp(page)
      expect(new URL(page.url()).pathname).not.toMatch(/^\/(login)?$/)
      await context.close()
    })

    test('a super admin reaches the admin panel and back without signing in again', async ({
      browser,
    }) => {
      const { context, page } = await onLogin(browser)
      await signInWithGoogle(page, ADMIN)
      await expect(page.getByTestId('super-admin-home')).toBeVisible()
      const panelUrl = await page
        .getByTestId('admin-panel-link')
        .getAttribute('href')
      expect(panelUrl).toBe(`${service.url}/admin`)

      // The panel: signed in already, by the web app's session.
      google.account = NOBODY
      await page.goto(panelUrl ?? '')
      await expect(page.locator('#adminEmail')).toHaveText(ADMIN.email)

      // Its sidebar (folded on a phone: the menu opens it) reaches every section.
      const menu = page.locator('#menuButton')
      const openNav = async () => {
        await menu.click()
        await expect(menu).toHaveAttribute('aria-expanded', 'true')
      }
      for (const section of SECTIONS) {
        const link = page.locator(`[data-section="${section}"]`)
        await openNav()
        await link.click()
        await expect(menu).toHaveAttribute('aria-expanded', 'false')
        await expect(page.locator(`#section-${section}`)).toBeVisible()
        await expect(link).toHaveAttribute('aria-current', 'page')
        expect(new URL(page.url()).hash).toBe(`#${section}`)
      }

      // Back to the web app: still signed in, as the admin.
      await openNav()
      const [webApp] = await Promise.all([
        context.waitForEvent('page'),
        page.locator('#openWebApp').click(),
      ])
      await expect(webApp.getByTestId('super-admin-home')).toBeVisible()
      await expect(webApp.getByTestId('web-sign-in')).toHaveCount(0)
      await webApp.close()

      // The panel's sign-out signs the web app out too.
      await page.goto(panelUrl ?? '')
      await expect(page.locator('#adminEmail')).toHaveText(ADMIN.email)
      await openNav()
      await page.locator('#signOut').click()
      await expect(page.locator('#signedOut')).toBeVisible()
      await page.goto(`${publicApp.url}/login`)
      await expect(page.getByTestId('web-sign-in')).toBeVisible()
      await context.close()
    })

    test('a member signed in on the web app gets no panel', async ({
      browser,
    }) => {
      const { context, page } = await onLogin(browser)
      await signInWithGoogle(page, MEMBER)
      await expect(page.getByTestId('admin-panel-link')).toHaveCount(0)
      await page.goto(`${service.url}/admin`)
      await expect(
        page.getByRole('link', { name: /sign in with google/i }),
      ).toBeVisible()
      await expect(page.locator('#adminEmail')).not.toHaveText(MEMBER.email)
      await context.close()
    })
  })
