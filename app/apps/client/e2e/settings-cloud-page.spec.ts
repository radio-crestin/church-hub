import { randomUUID } from 'node:crypto'
import {
  type APIRequestContext,
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { forgetPulledSuperAdmins } from './helpers/forget-pulled-super-admins'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import { signInAndOpen } from './helpers/web-sign-in'
import { PUBLIC_APP_URL } from '../playwright.config'

/**
 * Settings › Church Hub Cloud with its details, on the web app and on the
 * church computer: the Google account, the church and its page, the role
 * (a user, the owner, a Church Hub admin until their access ends), the
 * church's sync, its devices with when each was last seen (Revoke only for
 * whoever manages users, never on this device or the church computer) and
 * the account's other churches, each opening on the web. Against the
 * self-hosted backend, Google and the bucket stood in for.
 */

const OWNER = { sub: 'google-sc-owner', email: 'sc.owner@example.com' }
const MEMBER = { sub: 'google-sc-member', email: 'sc.member@example.com' }
const ADMIN = { sub: 'google-sc-admin', email: 'sc.admin@example.com' }
const RUN = Date.now()
const HOME = { name: `E2E Cloud Home ${RUN}`, city: 'Arad', country: 'RO' }
const OTHER = { name: `E2E Cloud Other ${RUN}`, city: 'Cluj', country: 'RO' }
const SINGER = 'E2E Cloud Singer'
const SLOW = { timeout: 90_000, intervals: [500, 1000, 2000] }
/** The app speaks the church's language: either. */
const YOU_OWN_IT = /(You own it|Ești proprietar)/
const THIS_DEVICE = /(This device|Acest dispozitiv)/
const CHURCH_COMPUTER = /(Church computer|Calculatorul bisericii)/

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** The admin audit log's bucket: a Church Hub admin's opening is written there. */
const backupEnv = (endpoint: string) => ({
  BACKUP_SECRET: 'e2e-sc-backup-secret',
  BACKUP_KEY_SECRET: 'e2e-sc-backup-key-secret',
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

/** A church the owner registered and named, with a super admin and the member as a user. */
async function church(profile: typeof HOME, adminName: string) {
  const owner = mintOwnerTicket(OWNER)
  const registered = await call('/sync/churches', {
    method: 'POST',
    body: JSON.stringify({ name: `${profile.name} PC`, ownerTicket: owner }),
  })
  await call(`/sync/churches/${registered.churchId}/changes`, {
    method: 'POST',
    token: registered.serverToken,
    body: JSON.stringify({
      changes: [
        user(adminName, { isSuperAdmin: 1, permissions: [] }),
        // Settings opens to whoever may view them; nothing more.
        user(SINGER, {
          email: MEMBER.email,
          permissions: ['songs.view', 'settings.view'],
        }),
      ],
    }),
  })
  const named = await call(
    `/sync/owner/churches/${registered.churchId}/profile`,
    { method: 'PUT', token: owner, body: JSON.stringify(profile) },
  )
  return { churchId: registered.churchId as string, slug: named.slug as string }
}

/** Signs in on the web app and opens the church named `name` in this browser (from the church menu). */
async function openOnWeb(
  browser: Browser,
  account: typeof OWNER,
  name: string,
) {
  google.account = account
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-US',
  })
  const page = await context.newPage()
  await signInAndOpen(page, publicApp.url, name)
  return { context, page }
}

/** Opens Settings › Church Hub Cloud on the web app (the app starts again). */
async function openWebCloudPage(page: Page) {
  await page.goto(`${publicApp.url}/settings/cloud`)
  await waitForApp(page)
  const cloud = page.getByTestId('church-hub-cloud-web')
  await expect(cloud.getByTestId('cloud-details')).toBeVisible({
    timeout: 30_000,
  })
  return cloud
}

/** Signs the PC's owner in the way the browser would, without a page. */
async function signInOnPc(request: APIRequestContext) {
  google.account = OWNER
  const started = await request.post('/api/sync/cloud/owner/sign-in', {
    data: { intent: 'manage' },
  })
  expect(started.status()).toBe(200)
  await followSignIn((await started.json()).data.authUrl)
}

test.describe
  .serial('Settings › Church Hub Cloud details', () => {
    test.setTimeout(240_000)
    let home: { churchId: string; slug: string }
    let other: { churchId: string; slug: string }

    test.beforeAll(async ({ request }) => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ...backupEnv(s3.endpoint),
        ALLOWED_ORIGINS: publicApp.url,
        ADMIN_EMAILS: ADMIN.email,
        SYNC_COMPACT_AFTER: '100000',
      })
      await publicApp.start()
      // A leftover church from another spec would be in the way.
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
      home = await church(HOME, 'E2E Cloud Admin')
      other = await church(OTHER, 'E2E Other Admin')
    })

    test.afterAll(async ({ request }) => {
      try {
        await request.post('/api/sync/cloud/sign-out')
        await request.delete('/api/sync/cloud')
        // The church's accounts came down with it: they go with it.
        const users = (await (await request.get('/api/users')).json()).data as {
          id: number
          name: string
        }[]
        for (const { id, name } of users) {
          if (name.startsWith('E2E Cloud ')) {
            await request.delete(`/api/users/${id}`)
          }
        }
        forgetPulledSuperAdmins('E2E Cloud ')
      } finally {
        await publicApp.stop()
        await service.dispose()
        await google.stop()
        await s3.stop()
      }
    })

    test('Cloud details for a user, an admin and the owner on the web and on the church computer; only the owner revokes others', async ({
      browser,
      page,
      request,
    }) => {
      await test.step('a user on the web: account, church, page, role and other churches; no devices to revoke', async () => {
        const { context, page } = await openOnWeb(browser, MEMBER, HOME.name)
        const cloud = await openWebCloudPage(page)
        await expect(cloud.getByTestId('cloud-details-account')).toHaveText(
          MEMBER.email,
        )
        await expect(cloud.getByTestId('cloud-details-church')).toHaveText(
          HOME.name,
        )
        await expect(cloud.getByTestId('cloud-details-page')).toHaveAttribute(
          'href',
          `${publicApp.url}/${home.slug}`,
        )
        await expect(cloud.getByTestId('cloud-details-place')).toHaveText(
          /^Arad, Rom(a|â)nia$/,
        )
        await expect(cloud.getByTestId('cloud-details-role')).toHaveText(
          new RegExp(`^(User|Utilizator): ${SINGER}$`),
        )
        await expect(cloud.getByTestId('cloud-details-manage')).toHaveAttribute(
          'href',
          `${publicApp.url}/present?signin`,
        )
        // A user who may not manage users or change settings: the sync is
        // shown, but no Sync now and no devices.
        await expect(cloud.getByTestId('cloud-details-last-sync')).toBeVisible()
        await expect(cloud.getByTestId('cloud-details-sync-now')).toHaveCount(0)
        await expect(cloud.getByTestId('cloud-details-devices')).toHaveCount(0)

        const others = cloud.getByTestId('cloud-other-church')
        await expect(others).toHaveCount(1)
        await expect(others).toContainText(OTHER.name)
        await expect(others).not.toContainText(YOU_OWN_IT)
        await expect(
          others.getByTestId('cloud-other-church-open'),
        ).toHaveAttribute('href', `${publicApp.url}/${other.slug}`)

        // Signing out keeps the church open here; the account is gone.
        await cloud.getByTestId('cloud-details-sign-out').click()
        await expect(cloud.getByTestId('cloud-details-account')).toHaveText(
          /^(Not signed in|Neconectat)$/,
        )
        await expect(cloud.getByTestId('cloud-details-sign-in')).toBeVisible()
        await expect(cloud.getByTestId('cloud-other-church')).toHaveCount(0)
        await context.close()
      })
      await test.step('a Church Hub admin on the web: their access, and until when', async () => {
        const { context, page } = await openOnWeb(browser, ADMIN, HOME.name)
        const cloud = await openWebCloudPage(page)
        await expect(cloud.getByTestId('cloud-details-role')).toHaveText(
          /^(Church Hub admin access until|Acces de administrator Church Hub până la) .+/,
        )
        const self = cloud
          .getByTestId('cloud-device')
          .filter({ hasText: `Church Hub admin — ${ADMIN.email}` })
        await expect(self).toContainText(THIS_DEVICE)
        await expect(self).toContainText(
          /(Church Hub admin until|administrator Church Hub până la)/,
        )
        await expect(self.getByTestId('cloud-device-revoke')).toHaveCount(0)
        await context.close()
      })
      await test.step('the owner on the web: their role, the sync, every device and Revoke for the others', async () => {
        const { context, page } = await openOnWeb(browser, OWNER, HOME.name)
        const cloud = await openWebCloudPage(page)
        await expect(cloud.getByTestId('cloud-details-account')).toHaveText(
          OWNER.email,
        )
        await expect(cloud.getByTestId('cloud-details-role')).toHaveText(
          /^(Owner of the church|Proprietarul bisericii)$/,
        )
        await expect(
          cloud.getByTestId('cloud-details-last-sync'),
        ).not.toHaveText(/^(Never|Niciodată)$/)
        await expect(cloud.getByTestId('cloud-details-sync-now')).toBeVisible()

        const rows = cloud.getByTestId('cloud-device')
        // The church computer first, kept.
        await expect(rows.first()).toContainText(CHURCH_COMPUTER)
        await expect(
          rows.first().getByTestId('cloud-device-revoke'),
        ).toHaveCount(0)
        const self = rows.filter({ hasText: `Web (${OWNER.email})` })
        await expect(self).toContainText(THIS_DEVICE)
        await expect(self.getByTestId('cloud-device-revoke')).toHaveCount(0)
        // The member's browser checked in when it joined: last seen.
        const member = rows.filter({ hasText: `Web (${MEMBER.email})` })
        await expect(member).toContainText(
          new RegExp(`${SINGER} · (last seen|ultima activitate)`),
        )
        await member.getByTestId('cloud-device-revoke').click()
        await page
          .getByTestId('cloud-device-revoke-confirm')
          .getByRole('button', { name: /^(Remove access|Retrage accesul)$/ })
          .click()
        await expect(member).toHaveCount(0, SLOW)

        const others = cloud.getByTestId('cloud-other-church')
        await expect(others).toHaveCount(1)
        await expect(others).toContainText(
          new RegExp(`${OTHER.city}, Rom(a|â)nia · ${YOU_OWN_IT.source}`),
        )
        await context.close()
      })
      await test.step('on the church computer: the same details, its devices, and the owner’s other churches on the web, for the owner alone', async () => {
        await signInOnPc(request)
        const recovered = await request.post(
          `/api/sync/cloud/owner/churches/${home.churchId}/recover`,
        )
        expect(recovered.ok(), await recovered.text()).toBe(true)
        await expect
          .poll(async () => {
            await request.post('/api/sync/now')
            const status = (
              await (await request.get('/api/sync/status')).json()
            ).data
            return status.lastSyncAt !== null && status.cloud?.profile !== null
          }, SLOW)
          .toBe(true)

        await page.goto('/settings/cloud')
        const details = page.getByTestId('cloud-details')
        await expect(details.getByTestId('cloud-details-account')).toHaveText(
          OWNER.email,
        )
        await expect(details.getByTestId('cloud-details-church')).toHaveText(
          HOME.name,
        )
        await expect(details.getByTestId('cloud-details-page')).toHaveAttribute(
          'href',
          `${PUBLIC_APP_URL}/${home.slug}`,
        )
        await expect(details.getByTestId('cloud-details-role')).toHaveText(
          /^(Owner of the church|Proprietarul bisericii)$/,
        )
        await expect(
          details.getByTestId('cloud-details-manage'),
        ).toHaveAttribute('href', `${PUBLIC_APP_URL}/present?signin`)
        await details.getByTestId('cloud-details-sync-now').click()
        await expect(details.getByTestId('cloud-details-pending')).toBeVisible()

        const rows = page
          .getByTestId('cloud-details-devices')
          .getByTestId('cloud-device')
        await expect(rows.first()).toContainText(CHURCH_COMPUTER)
        await expect(
          rows.first().getByTestId('cloud-device-revoke'),
        ).toHaveCount(0)
        await expect(
          rows
            .filter({ hasText: `Web (${OWNER.email})` })
            .getByTestId('cloud-device-revoke'),
        ).toBeVisible()

        // This user signed in here with the owner's Google account: theirs.
        const others = page.getByTestId('cloud-other-church')
        await expect(others).toHaveCount(1)
        await expect(others).toContainText(OTHER.name)
        await expect(
          others.getByTestId('cloud-other-church-open'),
        ).toHaveAttribute('href', `${PUBLIC_APP_URL}/${other.slug}`)

        // Another user who manages users here never sees them, not even with
        // the owner's email set as their own: only Google's word counts.
        const created = await request.post('/api/users', {
          data: {
            name: `E2E Cloud Manager ${RUN}`,
            email: OWNER.email,
            permissions: [
              'users.view',
              'users.edit',
              'settings.view',
              'settings.edit',
            ],
          },
        })
        expect(created.ok(), await created.text()).toBe(true)
        const managerId = (await created.json()).data.user.id as number
        const manager = await browser.newContext({
          baseURL: test.info().project.use.baseURL,
          storageState: { cookies: [], origins: [] },
        })
        try {
          await manager.request.post('/api/auth/login', {
            data: { userId: managerId },
          })
          const listed = '/api/sync/cloud/owner/account-churches'
          expect((await manager.request.get(listed)).status()).toBe(403)
          const managerPage = await manager.newPage()
          await managerPage.goto('/settings/cloud')
          await expect(managerPage.getByTestId('cloud-details')).toBeVisible()
          await expect(
            managerPage.getByTestId('cloud-details-church'),
          ).toHaveText(HOME.name)
          await expect(
            managerPage.getByTestId('cloud-other-church'),
          ).toHaveCount(0)
        } finally {
          await manager.close()
        }
      })
    })
  })
