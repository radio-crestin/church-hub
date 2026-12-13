import {
  type APIRequestContext,
  expect,
  type Locator,
  test,
} from '@playwright/test'

import { FakeApple } from './helpers/fake-apple'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * The PC's Church Hub Cloud sign-in with Apple, beside Google: with Sign
 * in with Apple set up on the sync service, Settings › Church Hub Cloud
 * offers both, Apple first and alike in size, wherever it offered Google
 * (choosing the cloud, recovering a church, claiming a guest church), and
 * an Apple account claims this PC's church through Apple's form post.
 * Apple, Google and the bucket are stood in for.
 */

const OWNER = { sub: '000123.e2e.pc-owner', email: 'pc.owner@example.com' }
/** The PC uploads the suite's whole library right after cloud sync turns on. */
const SLOW = { timeout: 60_000 }

const s3 = new FakeS3()
const apple = new FakeApple()
const google = new FakeGoogle()
const service = new SyncService()

async function cloudStatus(request: APIRequestContext) {
  return (await (await request.get('/api/sync/status')).json()).data
}

/** Apple first, then Google, both of a size. */
async function expectBothAlike(appleButton: Locator, googleButton: Locator) {
  await expect(appleButton).toHaveText(
    /^(Sign in with Apple|Conectează-te cu Apple)$/,
  )
  await expect(googleButton).toHaveText(
    /^(Sign in with Google|Conectează-te cu Google)$/,
  )
  const [a, g] = [
    await appleButton.boundingBox(),
    await googleButton.boundingBox(),
  ]
  expect(a && g && (a.x < g.x || a.y < g.y)).toBe(true)
  expect(a?.height).toBe(g?.height)
}

test.describe
  .serial('Church Hub Cloud sign-in with Apple on the PC', () => {
    test.setTimeout(240_000)

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await apple.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...apple.serviceEnv,
        ...google.serviceEnv,
        SYNC_COMPACT_AFTER: '100000',
      })
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
      await service.dispose()
      await apple.stop()
      await google.stop()
      await s3.stop()
    })

    test('on this computer only: choosing the cloud, and recovering, offer Apple and Google', async ({
      page,
      request,
    }) => {
      const providers = await request.get('/api/sync/cloud/owner/providers')
      expect((await providers.json()).data).toEqual({
        providers: ['apple', 'google'],
      })

      await page.goto('/settings/cloud')
      const section = page.getByTestId('church-hub-cloud')
      await expect(section.getByTestId('data-location')).toHaveAttribute(
        'data-setup',
        'local',
      )
      await expectBothAlike(
        section.getByTestId('cloud-recover-apple'),
        section.getByTestId('cloud-recover'),
      )

      // Two providers: choosing the cloud asks which, instead of leaving.
      await section.getByTestId('data-location-cloud').click()
      await expectBothAlike(
        section.getByTestId('data-location-sign-in-apple'),
        section.getByTestId('data-location-sign-in'),
      )
    })

    test('a guest church is claimed with Apple, through Apple’s form post', async ({
      page,
      request,
    }) => {
      await page.goto('/settings/cloud')
      const section = page.getByTestId('church-hub-cloud')
      await section.getByTestId('cloud-continue-guest').click()
      await expect(section.getByTestId('cloud-guest')).toBeVisible(SLOW)
      await expectBothAlike(
        section.getByTestId('cloud-claim-apple'),
        section.getByTestId('cloud-claim'),
      )

      apple.account = OWNER
      const popup = page.waitForEvent('popup')
      await section.getByTestId('cloud-claim-apple').click()
      const window = await popup
      await window.waitForURL(/\/api\/sync\/cloud\/owner\/callback/, {
        timeout: 30_000,
      })
      await expect(window.locator('body')).toContainText(
        `Signed in to Church Hub Cloud as ${OWNER.email}`,
      )
      await expect
        .poll(async () => (await cloudStatus(request)).cloud?.ownerEmail, SLOW)
        .toBe(OWNER.email)
      await expect(section.getByTestId('cloud-owner-email')).toContainText(
        OWNER.email,
        SLOW,
      )
    })
  })
