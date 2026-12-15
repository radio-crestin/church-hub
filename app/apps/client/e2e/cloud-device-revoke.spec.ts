import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { FakeS3 } from './helpers/fake-s3'
import { SYNC_BUCKET, SyncService } from './helpers/sync-service'

/**
 * Removing a device's access from Settings › Phones: the sync service
 * rewrites the whole library under a new path, which takes longer than
 * the server's idle limit on a big library. The revoke reaches the service
 * once and ends with the device refused; a failure says why in the dialog,
 * which stays open, and the server's log keeps the cause.
 */

const s3 = new FakeS3()
const service = new SyncService()

interface MintedDevice {
  deviceId: string
  token: string
}

const REVOKE_ROUTE =
  /DELETE \/sync\/churches\/:churchId\/devices\/:deviceId (\d{3})/g

async function mintDevice(
  request: APIRequestContext,
  name: string,
): Promise<MintedDevice> {
  const user = await request.post('/api/users', {
    data: { name: `${name} user`, permissions: ['songs.view'] },
  })
  const userId = (await user.json()).data.user.id as number
  const minted = await request.post('/api/sync/cloud/devices', {
    data: { userId, name },
  })
  expect(minted.status()).toBe(201)
  return (await minted.json()).data
}

/** Runs sync cycles until the PC has sent everything it queued. */
async function syncedAll(request: APIRequestContext): Promise<void> {
  await expect
    .poll(
      async () => {
        await request.post('/api/sync/now')
        const status = await (await request.get('/api/sync/status')).json()
        return status.data.pendingCount
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(0)
}

/** The status the sync service gives the device's token. */
async function tokenStatus(churchId: string, token: string): Promise<number> {
  const response = await fetch(
    `${service.url}/sync/churches/${churchId}/path`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return response.status
}

/** Settings › Phones with `name`'s row, once the devices are listed. */
async function openDeviceRow(page: Page, name: string) {
  const listed = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/sync/cloud/devices') && response.ok(),
  )
  await page.goto('/settings/phones')
  await listed
  return page.getByTestId('cloud-device').filter({ hasText: name })
}

async function confirmRevoke(page: Page, name: string) {
  const row = await openDeviceRow(page, name)
  await row.getByTestId('cloud-device-revoke').click()
  const dialog = page.getByTestId('cloud-device-revoke-confirm')
  await dialog.getByRole('button', { name: 'Remove access' }).click()
  return { row, dialog }
}

test.describe
  .serial('Removing a device’s access', () => {
    test.setTimeout(150_000)

    let churchId = ''

    test.beforeAll(async ({ request }) => {
      await s3.start()
      await service.start(s3.endpoint)
      const connected = await request.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status()).toBe(200)
      churchId = (await connected.json()).data.churchId
    })

    test.afterEach(() => {
      s3.delays.clear()
      s3.writeStatus = null
    })

    test.afterAll(async ({ request }) => {
      await request.delete('/api/sync/cloud')
      await service.dispose()
      await s3.stop()
    })

    test('a revoke slower than the server’s idle limit reaches the service once and ends with the device refused', async ({
      page,
    }) => {
      const name = `E2E Slow phone ${Date.now()}`
      const device = await mintDevice(page.request, name)
      expect(await tokenStatus(churchId, device.token)).toBe(200)
      // The revoke would wait for the first upload's writes: they go first.
      await syncedAll(page.request)
      const revokesBefore = [...service.log.matchAll(REVOKE_ROUTE)].length

      await setAppLanguage(page, 'en')
      // The church's state answers slowly: read, written and checked a few
      // times, the path move takes well past the server's 10 s.
      s3.delays.set(`/${SYNC_BUCKET}/sync-state/${churchId}.bin`, 4_000)
      const answered = page.waitForResponse(
        (response) =>
          response.request().method() === 'DELETE' &&
          response.url().endsWith(`/api/sync/cloud/devices/${device.deviceId}`),
        { timeout: 120_000 },
      )
      const started = Date.now()
      const { row, dialog } = await confirmRevoke(page, name)
      const response = await answered
      expect(response.status()).toBe(200)
      expect(Date.now() - started).toBeGreaterThan(10_000)

      await expect(dialog).toBeHidden()
      await expect(row).toContainText('Access removed')
      expect(await tokenStatus(churchId, device.token)).toBe(401)
      const revokes = [...service.log.matchAll(REVOKE_ROUTE)].slice(
        revokesBefore,
      )
      expect(revokes.map((match) => match[1])).toEqual(['200'])
    })

    test('revoking a device again answers as the first time', async ({
      request,
    }) => {
      const device = await mintDevice(request, `E2E Twice phone ${Date.now()}`)
      const first = await request.delete(
        `/api/sync/cloud/devices/${device.deviceId}`,
      )
      expect(first.status()).toBe(200)
      const again = await request.delete(
        `/api/sync/cloud/devices/${device.deviceId}`,
      )
      expect(again.status(), await again.text()).toBe(200)
      expect((await again.json()).data.readUrl).toBe(
        (await first.json()).data.readUrl,
      )
    })

    test('a service that fails says so in the dialog, which stays open, and the log keeps the cause', async ({
      page,
    }) => {
      const name = `E2E Refused phone ${Date.now()}`
      const device = await mintDevice(page.request, name)
      await setAppLanguage(page, 'en')
      // The bucket refuses every write: the service can't move the path.
      s3.writeStatus = 403
      const { dialog } = await confirmRevoke(page, name)

      await expect(dialog.getByTestId('service-unreachable')).toHaveText(
        'Church Hub’s online service isn’t responding. Try again later.',
      )
      await expect(dialog).toBeVisible()
      // Reading the path notes the device seen, a write: the bucket takes them again first.
      s3.writeStatus = null
      expect(await tokenStatus(churchId, device.token)).toBe(200)
      const logs = await page.request.get('/api/logs/content?days=1')
      expect((await logs.json()).data.serverTail).toMatch(
        /\[WARN\] \[backend\] Backend not answering an action: Sync service 5\d\d/,
      )

      // Cancelled, the dialog opens clean the next time.
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      const row = page.getByTestId('cloud-device').filter({ hasText: name })
      await row.getByTestId('cloud-device-revoke').click()
      await expect(dialog.getByTestId('service-unreachable')).toHaveCount(0)
    })

    test('a refusal the service explains shows the dialog’s own sentence, in Romanian too', async ({
      page,
    }) => {
      const name = `E2E Gone phone ${Date.now()}`
      await mintDevice(page.request, name)
      await setAppLanguage(page, 'ro')
      await page.route('**/api/sync/cloud/devices/*', (route) =>
        route.request().method() === 'DELETE'
          ? route.fulfill({
              status: 502,
              json: { error: 'Sync service 404 not_found: No such device' },
            })
          : route.fallback(),
      )
      const row = await openDeviceRow(page, name)
      await row.getByTestId('cloud-device-revoke').click()
      const dialog = page.getByTestId('cloud-device-revoke-confirm')
      await dialog.getByRole('button', { name: 'Retrage accesul' }).click()
      await expect(dialog.getByTestId('cloud-device-revoke-failed')).toHaveText(
        'Nu s-a putut retrage accesul dispozitivului. Încearcă din nou.',
      )
    })
  })
