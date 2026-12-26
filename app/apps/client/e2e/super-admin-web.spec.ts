import { randomUUID } from 'node:crypto'
import {
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { pageApi, waitForApp } from './helpers/web-app'
import {
  openChurchMenu,
  showWebAppIn,
  signInOnWeb,
} from './helpers/web-sign-in'

/**
 * A Church Hub super admin on the web app (an account on the backend's
 * admin allowlist): signed in from the church menu, the sidebar has Admin,
 * the app's page with every church on the service (not only their own),
 * the shared libraries (Church Hub's own first) and a link to the admin
 * panel online; they open any church in the app as its super admin, which
 * the church sees in its devices and the admin audit log records. Anyone else gets no Admin, the
 * page tells them it is admins' only, and the backend refuses their calls.
 * Against the self-hosted backend, Google and the bucket stood in for.
 */

const ADMIN = { sub: 'google-super-admin', email: 'super.admin@example.com' }
const OWNER = { sub: 'google-sa-owner', email: 'sa.owner@example.com' }
const MEMBER = { sub: 'google-sa-member', email: 'sa.member@example.com' }
const STRANGER = { sub: 'google-sa-stranger', email: 'sa.nobody@example.com' }
const RUN = Date.now()
const HARVEST = `E2E Harvest Church ${RUN}`
const GRACE = `E2E Grace Church ${RUN}`

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** The admin audit log's bucket, as the backend is given it. */
const backupEnv = (endpoint: string) => ({
  BACKUP_SECRET: 'e2e-sa-backup-secret',
  BACKUP_KEY_SECRET: 'e2e-sa-backup-key-secret',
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

const user = (name: string, data: Record<string, unknown> = {}) => {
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

/** A church server registered by its owner, with a super admin and users. */
async function church(name: string, users: ReturnType<typeof user>[]) {
  const registered = await call('/sync/churches', {
    method: 'POST',
    body: JSON.stringify({ name, ownerTicket: mintOwnerTicket(OWNER) }),
  })
  await call(`/sync/churches/${registered.churchId}/changes`, {
    method: 'POST',
    token: registered.serverToken,
    body: JSON.stringify({ changes: users }),
  })
  return registered as { churchId: string; serverToken: string }
}

/** Signed in on the web app as `account`; `phone`: on a Pixel 7, else a desktop. */
async function signedIn(
  browser: Browser,
  account: typeof ADMIN,
  phone = false,
) {
  google.account = account
  const context = await browser.newContext({
    ...(phone
      ? devices['Pixel 7']
      : { viewport: { width: 1280, height: 860 } }),
    locale: 'en-US',
  })
  const page = await context.newPage()
  await signInOnWeb(page, publicApp.url)
  return { context, page }
}

/** The account the church menu says is signed in, or null (it offers the sign-in). */
async function signedInAs(page: Page): Promise<string | null> {
  const menu = await openChurchMenu(page)
  const email = menu.getByTestId('church-menu-email')
  const signIn = menu.getByTestId('church-menu-sign-in')
  await expect(email.or(signIn)).toBeVisible()
  const who = (await email.isVisible()) ? await email.textContent() : null
  await page.keyboard.press('Escape')
  return who
}

/** The sidebar's Admin row (its drawer, on a phone). */
async function adminRow(page: Page) {
  if (await page.getByTestId('phone-menu-button').isVisible()) {
    await page.getByTestId('phone-menu-button').click()
  }
  return page.getByTestId('sidebar-link-admin')
}

/** The app's admin page, opened from the sidebar. */
async function openAdminPage(page: Page) {
  await page.keyboard.press('Escape')
  await (await adminRow(page)).click()
  await expect(page.getByTestId('admin-page')).toBeVisible()
  expect(new URL(page.url()).pathname).toMatch(/\/admin\/?$/)
}

test.describe
  .serial('A Church Hub super admin on the web app', () => {
    test.setTimeout(240_000)
    let harvest: { churchId: string; serverToken: string }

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

      harvest = await church(HARVEST, [
        user('E2E Pastor', { isSuperAdmin: 1, permissions: [] }),
      ])
      await church(GRACE, [
        user('E2E Elder', { isSuperAdmin: 1, permissions: [] }),
        user('E2E Singer', { email: MEMBER.email }),
      ])
    })

    test.afterAll(async () => {
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a super admin opens a church they are no user of as its super admin, audited, and reaches the admin panel and back without signing in again', async ({
      browser,
    }) => {
      const { context, page } = await signedIn(browser, ADMIN, true)
      await showWebAppIn(page, 'en')
      await openAdminPage(page)
      await page
        .getByTestId('admin-church')
        .filter({ hasText: HARVEST })
        .click()
      // The admin page's own server answers until the church's page opens.
      await expect(page).not.toHaveURL(/\/admin\/?$/, { timeout: 30_000 })
      await waitForApp(page)
      // An app page (the control room, or the first one its user may see), never `/`: the landing page on the hub.
      expect(new URL(page.url()).pathname).not.toBe('/')
      const me = await pageApi(page, 'GET', '/api/auth/me')
      const account = (
        me.json as { data: { name: string; permissions: string[] } }
      ).data
      expect(account.name).toBe('E2E Pastor')
      // Full access: songs, programs and users.
      expect(account.permissions).toEqual(
        expect.arrayContaining([
          'songs.edit',
          'programs.edit',
          'users.edit',
          'users.delete',
        ]),
      )

      // The church sees the device, named after the admin.
      const { devices: list } = await call(
        `/sync/churches/${harvest.churchId}/devices`,
        { method: 'GET', token: harvest.serverToken },
      )
      expect(JSON.stringify(list)).toContain(
        `Church Hub admin — ${ADMIN.email}`,
      )
      // And the admin audit log has the opening.
      const audit = [...s3.objects]
        .filter(([key]) => key.startsWith('/church-hub-backups/admin/audit/'))
        .map(([, body]) => JSON.parse(body.toString('utf8')))
      expect(audit).toContainEqual(
        expect.objectContaining({
          admin: ADMIN.email,
          action: 'open_church',
          target: harvest.churchId,
        }),
      )

      // The admin panel: signed in already, by the web app's session.
      await openAdminPage(page)
      // The shared libraries start with the ones Church Hub offers every app.
      await page.getByTestId('super-admin-tab-libraries').click()
      await expect(page.getByTestId('shared-library')).toContainText([
        /^Resurse Creștine.*Church Hub · 25[.,]967 /,
        /^BCEV Băicoi/,
        /^Cântări Creștine/,
      ])
      const panelUrl = await page
        .getByTestId('admin-panel-link')
        .getAttribute('href')
      expect(panelUrl).toBe(`${service.url}/admin`)
      google.account = STRANGER
      await page.goto(panelUrl ?? '')
      await expect(page.locator('#adminEmail')).toHaveText(ADMIN.email)
      const menu = page.locator('#menuButton')
      const openNav = async () => {
        await menu.click()
        await expect(menu).toHaveAttribute('aria-expanded', 'true')
      }
      await openNav()
      await page.locator('[data-section="libraries"]').click()
      await expect(page.locator('#libraryRows tr')).toContainText([
        'Resurse Creștine',
        'BCEV Băicoi',
        'Cântări Creștine',
      ])

      // Back to the web app: still signed in, as the admin.
      await openNav()
      const [webApp] = await Promise.all([
        context.waitForEvent('page'),
        page.locator('#openWebApp').click(),
      ])
      await expect(webApp.getByTestId('church-menu-panel')).toBeVisible({
        timeout: 150_000,
      })
      await waitForApp(webApp)
      expect(await signedInAs(webApp)).toBe(ADMIN.email)
      await webApp.close()

      // The panel's sign-out signs the web app out too.
      await page.goto(panelUrl ?? '')
      await openNav()
      await page.locator('#signOut').click()
      await expect(page.locator('#signedOut')).toBeVisible()
      await page.goto(`${publicApp.url}/present`)
      await waitForApp(page)
      expect(await signedInAs(page)).toBeNull()
      await context.close()
    })

    test('anyone else sees only their own churches, no Admin page nor admin panel, and the backend refuses them', async ({
      browser,
    }) => {
      // A member: their one church opens; no Admin in its sidebar.
      const member = await signedIn(browser, MEMBER)
      const menu = await openChurchMenu(member.page)
      await expect(menu.getByTestId('church-menu-current')).toContainText(GRACE)
      await expect(menu.getByTestId('church-menu-church')).toHaveCount(0)
      await member.page.keyboard.press('Escape')
      await expect(await adminRow(member.page)).toHaveCount(0)

      // The page itself, by its address: admins' only, and no church listed.
      const page = member.page
      await page.goto(new URL('admin', page.url()).toString())
      await waitForApp(page)
      await expect(page.getByTestId('admin-only')).toBeVisible()
      await expect(page.getByTestId('admin-church')).toHaveCount(0)
      // Nor the admin panel: it asks them to sign in.
      await page.goto(`${service.url}/admin`)
      await expect(
        page.getByRole('link', { name: /sign in with google/i }),
      ).toBeVisible()
      await expect(page.locator('#adminEmail')).not.toHaveText(MEMBER.email)
      await member.context.close()

      // The backend refuses a member's ticket on the admin's routes.
      const ticket = mintOwnerTicket(MEMBER)
      const libraries = await fetch(`${service.url}/sync/member/libraries`, {
        headers: { Authorization: `Bearer ${ticket}` },
      })
      expect(libraries.status).toBe(403)
      const others = await fetch(
        `${service.url}/sync/member/churches/${harvest.churchId}/devices`,
        { method: 'POST', headers: { Authorization: `Bearer ${ticket}` } },
      )
      expect(others.status).toBe(403)

      // Someone in no church: offered to join or start one, no Admin.
      const stranger = await signedIn(browser, STRANGER)
      await expect(stranger.page.getByTestId('church-menu-empty')).toBeVisible()
      await stranger.page.keyboard.press('Escape')
      await expect(await adminRow(stranger.page)).toHaveCount(0)
      await stranger.context.close()
    })
  })
