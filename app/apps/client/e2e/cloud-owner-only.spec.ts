import {
  type APIRequestContext,
  type APIResponse,
  type Browser,
  expect,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { SyncService } from './helpers/sync-service'

/**
 * The owner's Google session on the church computer acts for whoever signed
 * in for it there, alone: another user who manages users on the same
 * computer gets 403 owner_only on every route that uses it (the owner's
 * churches, recover, accept, transfer, revoke every device, the church's
 * profile), and Settings › Church Hub Cloud tells them why instead of
 * offering the owner's tools. The owner's own calls go on working. Against
 * the self-hosted backend, Google and the bucket stood in for.
 */

const OWNER = { sub: 'google-owner-only', email: 'owner.only@example.com' }
const RUN = Date.now()
const MANAGER = `E2E Owner-only Manager ${RUN}`
const SLOW = { timeout: 60_000 }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()

async function ownerSession(request: APIRequestContext) {
  const status = (await (await request.get('/api/sync/status')).json()).data
  return status.ownerSession as { email: string; yours: boolean } | null
}

/** Another user of this computer, who manages users, signed in. */
async function signedInManager(
  browser: Browser,
  request: APIRequestContext,
): Promise<{
  id: number
  context: Awaited<ReturnType<Browser['newContext']>>
}> {
  const created = await request.post('/api/users', {
    data: {
      name: MANAGER,
      permissions: [
        'users.view',
        'users.edit',
        'settings.view',
        'settings.edit',
      ],
    },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const id = (await created.json()).data.user.id as number
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId: id },
  })
  expect(login.ok(), await login.text()).toBe(true)
  return { id, context }
}

test.describe
  .serial('The owner’s session is for whoever signed in for it', () => {
    test.setTimeout(240_000)
    let churchId = ''
    let managerId = 0

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        SYNC_COMPACT_AFTER: '100000',
      })
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await request.post('/api/sync/cloud/owner/sign-out')
      if (managerId) await request.delete(`/api/users/${managerId}`)
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('the owner’s session acts only for the owner: another user who manages users gets owner_only, and with no owner signed in nothing acts as one', async ({
      browser,
      page,
      request,
    }) => {
      await test.step('another user who manages users gets owner_only on every route that uses it, and is told why', async () => {
        // The owner signs in here and turns cloud sync on with their account.
        google.account = OWNER
        const started = await request.post('/api/sync/cloud/owner/sign-in', {
          data: { intent: 'connect', serviceUrl: service.url },
        })
        expect(started.status()).toBe(200)
        await followSignIn((await started.json()).data.authUrl)
        await expect
          .poll(async () => {
            const status = (
              await (await request.get('/api/sync/status')).json()
            ).data
            return status.cloud?.ownerEmail ?? null
          }, SLOW)
          .toBe(OWNER.email)
        churchId = (await (await request.get('/api/sync/status')).json()).data
          .cloud.churchId
        expect(await ownerSession(request)).toMatchObject({
          email: OWNER.email,
          yours: true,
        })

        const manager = await signedInManager(browser, request)
        managerId = manager.id
        const api = manager.context.request
        expect(await ownerSession(api)).toMatchObject({ yours: false })

        const church = `/api/sync/cloud/owner/churches/${churchId}`
        const calls: [string, () => Promise<APIResponse>][] = [
          ['churches', () => api.get('/api/sync/cloud/owner/churches')],
          [
            'account-churches',
            () => api.get('/api/sync/cloud/owner/account-churches'),
          ],
          ['reset', () => api.post('/api/sync/cloud/owner/reset')],
          ['recover', () => api.post(`${church}/recover`)],
          ['accept', () => api.post(`${church}/accept`)],
          [
            'transfer',
            () =>
              api.post(`${church}/transfer`, {
                data: { email: 'someone.else@example.com' },
              }),
          ],
          [
            'profile',
            () =>
              api.put('/api/sync/cloud/profile', {
                data: { name: `E2E Taken ${RUN}`, city: 'Arad', country: 'RO' },
              }),
          ],
        ]
        for (const [name, call] of calls) {
          const answer = await call()
          expect(answer.status(), name).toBe(403)
          expect((await answer.json()).error, name).toBe('owner_only')
        }

        // Settings › Church Hub Cloud tells them why, without the owner's tools.
        const managerPage = await manager.context.newPage()
        await managerPage.goto('/settings/cloud')
        await expect(
          managerPage.getByTestId('cloud-owner-elsewhere'),
        ).toBeVisible(SLOW)
        await expect(managerPage.getByTestId('cloud-owner-tools')).toHaveCount(
          0,
        )
        await manager.context.close()

        // The owner's own calls go on working, and their tools show.
        expect(
          (await request.get('/api/sync/cloud/owner/churches')).status(),
        ).toBe(200)
        await page.goto('/settings/cloud')
        await expect(page.getByTestId('cloud-owner-tools')).toBeVisible(SLOW)
        await expect(page.getByTestId('cloud-owner-elsewhere')).toHaveCount(0)
      })
      await test.step('with no owner signed in, nothing acts as the owner, not even the computer’s own window', async () => {
        await request.post('/api/sync/cloud/owner/sign-out')
        expect(await ownerSession(request)).toBeNull()
        const church = `/api/sync/cloud/owner/churches/${churchId}`
        for (const [name, answer] of [
          ['churches', await request.get('/api/sync/cloud/owner/churches')],
          ['reset', await request.post('/api/sync/cloud/owner/reset')],
          ['recover', await request.post(`${church}/recover`)],
          [
            'profile',
            await request.put('/api/sync/cloud/profile', {
              data: {
                name: `E2E Untouched ${RUN}`,
                city: 'Arad',
                country: 'RO',
              },
            }),
          ],
        ] as const) {
          expect(answer.status(), name).toBe(403)
          expect((await answer.json()).error, name).toBe('owner_only')
        }
        // Signing in again opens the owner's tools again.
        google.account = OWNER
        const started = await request.post('/api/sync/cloud/owner/sign-in', {
          data: { intent: 'manage' },
        })
        expect(started.status()).toBe(200)
        await followSignIn((await started.json()).data.authUrl)
        await expect
          .poll(() => ownerSession(request), SLOW)
          .toMatchObject({
            yours: true,
          })
        expect(
          (await request.get('/api/sync/cloud/owner/churches')).status(),
        ).toBe(200)
      })
    })
  })
