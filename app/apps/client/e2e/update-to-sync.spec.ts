import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * A computer too old to sync with its church (CH-477, docs/sync-format.md)
 * says so in the sidebar, in both languages, says that nothing is lost, and
 * leads to the update; everything else in the app works on. The sync service
 * here takes no format as old as this app's.
 */

const s3 = new FakeS3()
const service = new SyncService()
const server = new ExtraServer()

let api: APIRequestContext
let context: BrowserContext
let page: Page

const row = () => page.getByTestId('backend-status-indicator')
const panel = () => page.getByTestId('update-to-sync')

const syncNow = async () => (await api.post('/api/sync/now')).json()

async function pending(): Promise<number> {
  return (await (await api.get('/api/sync/status')).json()).data.pendingCount
}

test.describe
  .serial('A version too old to sync', () => {
    test.setTimeout(180_000)

    test.beforeAll(async ({ browser }) => {
      await s3.start()
      await service.start(s3.endpoint)
      await server.start()
      api = await server.adminRequest()
      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      expect(connected.status(), await connected.text()).toBe(200)
      await expect
        .poll(async () => (await syncNow()).error ?? (await pending()), {
          timeout: 60_000,
        })
        .toBe(0)
      await service.dispose()
      await service.start(s3.endpoint, { SYNC_LOWEST_FORMAT: '3' })
      context = await browser.newContext({
        baseURL: server.baseURL,
        storageState: await api.storageState(),
      })
      page = await context.newPage()
      await setAppLanguage(page, 'en')
    })

    test.afterAll(async () => {
      await context?.close()
      await api?.dispose()
      await server.dispose()
      await service.dispose()
      await s3.stop()
    })

    test('the sidebar says it at once, what waits, and the way to the update; the app works on', async () => {
      await page.goto('/songs')
      await expect(row()).toBeHidden()
      const saved = await api.post('/api/songs', {
        data: {
          title: 'Typed on the old version',
          slides: [{ content: '<p>One</p>', sortOrder: 0 }],
        },
      })
      expect(saved.ok()).toBe(true)
      expect((await syncNow()).error).toBe('update_required')

      await expect(row()).toHaveText('Update to sync1')
      await row().click()
      await expect(panel()).toContainText('Update Church Hub to sync')
      await expect(panel()).toContainText('Your changes stay on this computer')
      await expect(page.getByTestId('backend-status-pending')).toHaveText(
        'Changes to sync: 1',
      )
      await page.getByTestId('update-to-sync-button').click()
      await expect(page).toHaveURL(/\/settings\/updates$/)
      await expect(panel()).toBeHidden()
      // It never calls itself the latest version while it is too old.
      await expect(page.getByTestId('sync-needs-update')).toBeVisible()
      await expect(page.getByTestId('update-panel')).not.toContainText(
        'latest version',
      )

      const songs = await api.get('/api/songs/search?q=Typed%20on%20the%20old')
      expect(JSON.stringify(await songs.json())).toContain(
        'Typed on the old version',
      )
    })

    test('Settings offers the update, not a sync that can’t work', async () => {
      await page.goto('/settings/cloud')
      const details = page.getByTestId('cloud-details')
      await expect(details.getByTestId('cloud-details-error')).toContainText(
        'Update Church Hub to sync',
      )
      await expect(details.getByTestId('cloud-details-sync-now')).toBeHidden()
      await page.goto('/settings/backup')
      const backup = page.getByRole('main')
      await expect(backup.getByText('Sync now')).toBeHidden()
      await backup.getByTestId('update-to-sync-button').click()
      await expect(page).toHaveURL(/\/settings\/updates$/)
    })

    test('in Romanian it speaks of syncing too', async () => {
      await setAppLanguage(page, 'ro')
      await page.goto('/songs')
      await expect(row()).toContainText('Actualizează pentru sincronizare')
      await row().click()
      await expect(panel()).toContainText(
        'Modificările tale rămân pe acest calculator',
      )
      await page.keyboard.press('Escape')
      await expect(panel()).toBeHidden()
    })

    test('once it is taken again, the change goes out and the row is gone', async () => {
      await service.dispose()
      await service.start(s3.endpoint)
      await expect
        .poll(async () => (await syncNow()).error ?? (await pending()))
        .toBe(0)
      await expect(row()).toBeHidden()
    })
  })
