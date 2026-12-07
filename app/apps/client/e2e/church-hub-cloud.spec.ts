import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * One Church Hub Cloud sign-in: a single Google sign-in (one trip through
 * the account chooser) turns on cloud sync and cloud backups, from
 * onboarding or from the selector on Settings › Church Hub Cloud; one Sign
 * out (or choosing "only on this computer") turns both off, and the church
 * and backups stay in the cloud. Installs signed in to only one of the two
 * before (cloud sync, or cloud backup) turn the other on from the page, and
 * the next sign-in links cloud backups by itself. Against the self-hosted
 * backend with Google and the buckets stood in for.
 */

const OWNER = { sub: 'google-hub-owner', email: 'hub.owner@example.com' }
const NEXT = /^(Next|Continuă)$/
const SIGN_IN = /^(Sign in with Google|Conectează-te cu Google)$/
const SIDEBAR_KEY = 'sidebar_configuration'
/**
 * Turning cloud sync on uploads the suite's whole library (tens of
 * thousands of songs), which keeps the server busy a while.
 */
const SLOW = { timeout: 60_000 }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()

/** The private backup bucket's settings, as the service is given them. */
const backupEnv = (endpoint: string) => ({
  BACKUP_SECRET: 'e2e-hub-backup-secret',
  BACKUP_KEY_SECRET: 'e2e-hub-backup-key-secret',
  BACKUP_S3_ENDPOINT: endpoint,
  BACKUP_S3_BUCKET: 'church-hub-backups',
  BACKUP_S3_REGION: 'us-east-1',
  BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
  BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
})

async function syncStatus(request: APIRequestContext) {
  return (await (await request.get('/api/sync/status')).json()).data
}

async function backupStatus(request: APIRequestContext) {
  return (await (await request.get('/api/backup/cloud/status')).json()).data
}

/** Signs this PC out of everything, as a fresh install would be. */
async function signOutEverywhere(request: APIRequestContext) {
  await request.post('/api/backup/cloud/sign-out', {
    data: { deleteBackups: false },
  })
  await request.post('/api/sync/cloud/owner/sign-out')
  await request.delete('/api/sync/cloud')
}

/** Counts the trips through Google's account chooser from this page on. */
function countGoogleSignIns(context: BrowserContext) {
  const trips: string[] = []
  context.on('request', (request) => {
    if (request.url().startsWith(`${google.url}/authorize`)) {
      trips.push(request.url())
    }
  })
  return trips
}

/** Clicks a button that opens Google, and follows the window to this PC. */
async function signInFrom(page: Page, button: Locator, callback: RegExp) {
  const popup = page.waitForEvent('popup')
  await button.click()
  const window = await popup
  await window.waitForURL(callback, SLOW)
  await expect(window.locator('body')).toContainText(
    'Signed in to Church Hub Cloud',
  )
}

const OWNER_CALLBACK = /\/api\/sync\/cloud\/owner\/callback/
const BACKUP_CALLBACK = /\/api\/backup\/cloud\/callback/

test.describe
  .serial('Church Hub Cloud sign-in', () => {
    test.setTimeout(240_000)

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await google.start()
      google.account = OWNER
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ...backupEnv(s3.endpoint),
        SYNC_COMPACT_AFTER: '100000',
      })
      await signOutEverywhere(request)
    })

    test.afterAll(async ({ request }) => {
      await signOutEverywhere(request)
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('onboarding: one sign-in turns on cloud sync and cloud backups', async ({
      page,
      request,
    }) => {
      const sidebar = await (
        await request.get(`/api/settings/app_settings/${SIDEBAR_KEY}`)
      ).json()
      await request.post('/api/settings/app_settings', {
        data: { key: 'onboarding_pending', value: 'true' },
      })
      try {
        await page.goto('/')
        const onboarding = page.getByTestId('onboarding')
        await onboarding.getByRole('button', { name: NEXT }).click()
        await onboarding.getByRole('button', { name: NEXT }).click()
        await expect(
          onboarding.getByRole('heading', { name: 'Church Hub Cloud' }),
        ).toBeVisible()

        await onboarding
          .getByTestId('church-profile-name')
          .fill('Biserica Emanuel')
        await onboarding.getByTestId('church-profile-city').fill('Arad')
        const trips = countGoogleSignIns(page.context())
        await signInFrom(
          page,
          onboarding.getByRole('button', { name: SIGN_IN }),
          OWNER_CALLBACK,
        )
        const connected = onboarding.getByTestId('onboarding-cloud-connected')
        await expect(connected).toContainText(OWNER.email, SLOW)
        await expect(
          connected.getByTestId('onboarding-cloud-backups-on'),
        ).toBeVisible()
        // The same sign-in named the church and gave it its page's slug.
        await expect(
          connected.getByTestId('onboarding-cloud-page'),
        ).toContainText('/biserica-emanuel-arad')
        expect(trips).toHaveLength(1)
      } finally {
        await request.post('/api/settings/app_settings', {
          data: { key: 'onboarding_pending', value: 'false' },
        })
        if (sidebar.data?.value) {
          await request.post('/api/settings/app_settings', {
            data: { key: SIDEBAR_KEY, value: sidebar.data.value },
          })
        }
      }

      expect((await syncStatus(request)).cloud.ownerEmail).toBe(OWNER.email)
      expect(await backupStatus(request)).toMatchObject({
        signedIn: true,
        email: OWNER.email,
      })
    })

    test('one Sign out turns both off; the church and backups stay in the cloud', async ({
      page,
      request,
    }) => {
      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-hub-cloud')
      await expect(card.getByTestId('cloud-account-email')).toHaveText(
        OWNER.email,
      )
      await expect(card.getByTestId('cloud-owner-email')).toContainText(
        OWNER.email,
      )
      await expect(card.getByTestId('cloud-backup-now')).toBeVisible()

      await card.getByTestId('cloud-sign-out').click()
      await page
        .getByTestId('cloud-sign-out-confirm')
        .locator('button')
        .last()
        .click()
      await expect(card.getByTestId('data-location')).toHaveAttribute(
        'data-setup',
        'local',
      )
      await expect(card.getByTestId('cloud-account')).toHaveCount(0)
      await expect(card.getByTestId('cloud-backup-panel')).toHaveCount(0)

      const sync = await syncStatus(request)
      expect(sync.cloud).toBeNull()
      expect(sync.ownerSession).toBeNull()
      expect((await backupStatus(request)).signedIn).toBe(false)
    })

    test('Settings: one sign-in turns on cloud sync and cloud backups', async ({
      page,
      request,
    }) => {
      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-hub-cloud')
      const choice = card.getByTestId('data-location-cloud')
      // Signed out: on this computer only, one Google sign-in to choose
      // the cloud; no backup sign-in of its own.
      await expect(choice).toHaveAttribute('aria-checked', 'false')
      await expect(card.getByTestId('cloud-backup-sign-in')).toHaveCount(0)

      const trips = countGoogleSignIns(page.context())
      await signInFrom(page, choice, OWNER_CALLBACK)
      await expect(choice).toHaveAttribute('aria-checked', 'true', SLOW)
      await expect(card.getByTestId('cloud-account-email')).toHaveText(
        OWNER.email,
        SLOW,
      )
      await expect(card.getByTestId('cloud-owner-email')).toContainText(
        OWNER.email,
      )
      await expect(card.getByTestId('cloud-backup-now')).toBeVisible()
      expect(trips).toHaveLength(1)

      // The church signed out of before stayed the account's, next to the
      // new one, ready to recover.
      const churches = await (
        await request.get('/api/sync/cloud/owner/churches')
      ).json()
      expect(churches.data.churches).toHaveLength(2)
    })

    test('an install signed in to cloud sync only: the next sign-in links cloud backups', async ({
      page,
      request,
    }) => {
      // As an install from before: cloud sync on, cloud backup never signed
      // in, and the owner's one-hour session over.
      await request.post('/api/backup/cloud/sign-out', {
        data: { deleteBackups: false },
      })
      await request.post('/api/sync/cloud/owner/sign-out')
      const churchId = (await syncStatus(request)).cloud.churchId

      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-hub-cloud')
      await expect(card.getByTestId('cloud-account-email')).toHaveText(
        OWNER.email,
      )
      await expect(card.getByTestId('cloud-backup-sign-in')).toBeVisible()

      await signInFrom(page, card.getByTestId('cloud-manage'), OWNER_CALLBACK)
      await expect(card.getByTestId('cloud-owner-tools')).toBeVisible(SLOW)
      await expect(card.getByTestId('cloud-backup-now')).toBeVisible()
      expect(await backupStatus(request)).toMatchObject({
        signedIn: true,
        email: OWNER.email,
      })
      // The church it synced with is the same one.
      expect((await syncStatus(request)).cloud.churchId).toBe(churchId)
    })

    test('an install signed in to cloud sync only: Turn on cloud backups', async ({
      page,
      request,
    }) => {
      await request.post('/api/backup/cloud/sign-out', {
        data: { deleteBackups: false },
      })
      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-hub-cloud')
      await signInFrom(
        page,
        card.getByTestId('cloud-backup-sign-in'),
        BACKUP_CALLBACK,
      )
      await expect(card.getByTestId('cloud-backup-now')).toBeVisible(SLOW)
      expect((await backupStatus(request)).signedIn).toBe(true)
      expect((await syncStatus(request)).cloud.ownerEmail).toBe(OWNER.email)
    })

    test('an install signed in to cloud backup only: Turn on cloud sync', async ({
      page,
      request,
    }) => {
      // Cloud sync off on this PC; cloud backup stays signed in.
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
      expect((await backupStatus(request)).signedIn).toBe(true)

      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-hub-cloud')
      await expect(card.getByTestId('cloud-account-email')).toHaveText(
        OWNER.email,
      )
      await expect(card.getByTestId('cloud-backup-now')).toBeVisible()
      // Signed in already: no guest church offered.
      await expect(card.getByTestId('cloud-continue-guest')).toHaveCount(0)

      await signInFrom(
        page,
        card.getByTestId('cloud-sync-turn-on'),
        OWNER_CALLBACK,
      )
      await expect(card.getByTestId('cloud-owner-email')).toContainText(
        OWNER.email,
        SLOW,
      )
      expect(await backupStatus(request)).toMatchObject({
        signedIn: true,
        email: OWNER.email,
      })
    })

    test('choosing only this computer asks, then turns both off', async ({
      page,
      request,
    }) => {
      await page.goto('/settings/cloud')
      const card = page.getByTestId('church-hub-cloud')
      const picker = card.getByTestId('data-location')
      await expect(picker).toHaveAttribute('data-setup', 'complete')

      await card.getByTestId('data-location-local').click()
      const confirm = page.getByTestId('cloud-local-confirm')
      await expect(confirm).toContainText(/(stay in the cloud|rămân în cloud)/)
      await confirm.locator('button').last().click()
      await expect(picker).toHaveAttribute('data-setup', 'local', SLOW)
      await expect(card.getByTestId('cloud-account')).toHaveCount(0)

      const sync = await syncStatus(request)
      expect(sync.cloud).toBeNull()
      expect(sync.ownerSession).toBeNull()
      expect((await backupStatus(request)).signedIn).toBe(false)
    })
  })
