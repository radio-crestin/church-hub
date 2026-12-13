import {
  type APIRequestContext,
  expect,
  type Locator,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { FakeTelnyx } from './helpers/fake-telnyx'
import { SyncService } from './helpers/sync-service'

/**
 * The PC's Church Hub Cloud sign-in with a code sent by email, beside
 * Google: with Telnyx set up on the sync service, Settings › Church Hub
 * Cloud offers "Sign in with email" wherever it offers Google, and the
 * sign-in window is the sync service's own code page: the person types
 * their email, gets a code, a wrong one is said to be wrong, the right one
 * claims this PC's church. Google, Telnyx and the bucket are stood in for.
 */

const OWNER_EMAIL = 'code.owner@example.com'
/** The PC uploads the suite's whole library right after cloud sync turns on. */
const SLOW = { timeout: 60_000 }

const s3 = new FakeS3()
const google = new FakeGoogle()
const telnyx = new FakeTelnyx()
const service = new SyncService()

async function cloudStatus(request: APIRequestContext) {
  return (await (await request.get('/api/sync/status')).json()).data
}

/** Google first, then email, both of a size. */
async function expectBothAlike(googleButton: Locator, emailButton: Locator) {
  await expect(googleButton).toHaveText(
    /^(Sign in with Google|Conectează-te cu Google)$/,
  )
  await expect(emailButton).toHaveText(
    /^(Sign in with email|Conectează-te cu emailul)$/,
  )
  const [g, e] = [
    await googleButton.boundingBox(),
    await emailButton.boundingBox(),
  ]
  expect(g && e && (g.x < e.x || g.y < e.y)).toBe(true)
  expect(g?.height).toBe(e?.height)
}

test.describe
  .serial('Church Hub Cloud sign-in with an email code on the PC', () => {
    test.setTimeout(240_000)

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await google.start()
      await telnyx.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ...telnyx.serviceEnv,
        SYNC_COMPACT_AFTER: '100000',
      })
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
      await service.dispose()
      await google.stop()
      await telnyx.stop()
      await s3.stop()
    })

    test('recovering a church offers Google and email, alike', async ({
      page,
      request,
    }) => {
      const providers = await request.get('/api/sync/cloud/owner/providers')
      expect((await providers.json()).data).toEqual({
        providers: ['google', 'email'],
      })
      await page.goto('/settings/cloud')
      const section = page.getByTestId('church-hub-cloud')
      await expectBothAlike(
        section.getByTestId('cloud-recover'),
        section.getByTestId('cloud-recover-email'),
      )
    })

    test('a guest church is claimed with an email code, on the sync service’s code page', async ({
      page,
      request,
    }) => {
      await page.goto('/settings/cloud')
      const section = page.getByTestId('church-hub-cloud')
      await section.getByTestId('cloud-continue-guest').click()
      await expect(section.getByTestId('cloud-guest')).toBeVisible(SLOW)

      const popup = page.waitForEvent('popup')
      await section.getByTestId('cloud-claim-email').click()
      const window = await popup
      await window.waitForURL(/\/sync\/auth\/email\?flow=/)
      await expect(
        window.getByRole('heading', { name: 'Sign in with email' }),
      ).toBeVisible()

      await window.getByLabel('Email').fill(OWNER_EMAIL)
      await window.getByRole('button', { name: 'Email me a code' }).click()
      await expect(window.getByTestId('email-code-form')).toBeVisible()
      await expect(
        window.getByText(`If ${OWNER_EMAIL} can receive sign-in codes`),
      ).toBeVisible()
      const code = telnyx.codeFor(OWNER_EMAIL)

      await window
        .getByLabel('Code')
        .fill(code === '000000' ? '111111' : '000000')
      await window.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(window.getByRole('alert')).toHaveText(
        'Incorrect code. Check it and try again.',
      )

      await window.getByLabel('Code').fill(code)
      await window.getByRole('button', { name: 'Sign in', exact: true }).click()
      await window.waitForURL(/\/api\/sync\/cloud\/owner\/callback/, {
        timeout: 30_000,
      })
      await expect(window.locator('body')).toContainText(
        `Signed in to Church Hub Cloud as ${OWNER_EMAIL}`,
      )
      await expect
        .poll(async () => (await cloudStatus(request)).cloud?.ownerEmail, SLOW)
        .toBe(OWNER_EMAIL)
    })
  })
