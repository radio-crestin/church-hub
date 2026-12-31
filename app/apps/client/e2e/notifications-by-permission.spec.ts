import { PUBLIC_ACCOUNT } from '@church-hub/permissions'
import { type Browser, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import {
  addLinkSource,
  checkSource,
  clearNotifications,
  deleteCategoriesNamed,
  openSongXml,
  publishSongFolder,
  setAutoUpdate,
  stopSongUpdates,
} from './helpers/song-folder-source'

/**
 * An account gets only the notifications it may act on. Public (songs and
 * the Bible) gets none of the song sync's (they take adding songs) nor the
 * app's updates (they take changing the settings): not listed, not on the
 * bell, and it cannot read or remove them for the others. An admin still
 * gets them, and syncs the waiting songs from the notification.
 */

// Letters only: titles lose their digits on the way in.
const tag = String(Date.now()).replace(/\d/g, (d) => 'abcdefghij'[Number(d)])
const categoryName = `E2E Notificari permisiuni ${tag}`
const folder = `/notifications-by-permission/${tag}`
const first = {
  id: 'a',
  title: `Cantare sincronizata ${tag}`,
  lyrics: `${tag} cer senin peste campii de grau copt`,
}
const waiting = {
  id: 'b',
  title: `Cantare in asteptare ${tag}`,
  lyrics: `${tag} valuri albe se sparg pe tarmul de piatra`,
}

const folderSongs = (songs: { id: string; title: string; lyrics: string }[]) =>
  songs.map((s) => ({ ...s, xml: openSongXml(s.title, [s.lyrics]) }))

async function signedIn(browser: Browser, userId: number) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    locale: 'en-US',
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok(), await login.text()).toBe(true)
  return context
}

test.describe('Notifications by permission', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  const s3 = new FakeS3()
  let sourceId = ''
  let publicUserId = 0

  test.beforeAll(async ({ request }) => {
    await s3.start()
    await clearNotifications(request)
    const created = await request.post('/api/users', {
      data: {
        name: `E2E Public ${tag}`,
        permissions: [...PUBLIC_ACCOUNT.permissions],
      },
    })
    expect(created.ok(), await created.text()).toBe(true)
    publicUserId = (await created.json()).data.user.id

    // One song synced, then one waiting for approval, then a new version.
    const url = publishSongFolder(
      s3,
      folder,
      categoryName,
      folderSongs([first]),
      'one',
    )
    sourceId = await addLinkSource(request, url)
    await setAutoUpdate(request, true)
    expect(await checkSource(request, sourceId)).toMatchObject({ imported: 1 })
    await setAutoUpdate(request, false)
    publishSongFolder(
      s3,
      folder,
      categoryName,
      folderSongs([first, waiting]),
      'two',
    )
    expect(await checkSource(request, sourceId)).toMatchObject({ newCount: 1 })
    const recorded = await request.post('/api/notifications/app-update', {
      data: { version: '99.0.0' },
    })
    expect(recorded.ok(), await recorded.text()).toBe(true)
  })

  test.afterAll(async ({ request }) => {
    await stopSongUpdates(request)
    await deleteCategoriesNamed(request, [categoryName])
    await setAutoUpdate(request, true)
    if (sourceId) await request.delete(`/api/song-sources/${sourceId}`)
    if (publicUserId) await request.delete(`/api/users/${publicUserId}`)
    await clearNotifications(request)
    await s3.stop()
  })

  test('Public gets none of them, and changes none of them', async ({
    browser,
    request,
  }) => {
    const context = await signedIn(browser, publicUserId)
    const api = context.request

    const listed = await api.get('/api/notifications')
    expect(listed.ok()).toBe(true)
    expect((await listed.json()).data).toEqual([])

    // What waits for a sync, and recording a version, are for others.
    expect((await api.get('/api/song-sources/updates')).status()).toBe(403)
    expect(
      (
        await api.post('/api/notifications/app-update', {
          data: { version: '98.0.0' },
        })
      ).status(),
    ).toBe(403)

    // Reading or removing them all, or one by its id, touches none.
    const theirs = (await (await request.get('/api/notifications')).json())
      .data as { id: string; readAt: number | null }[]
    expect(theirs).toHaveLength(3)
    await api.post('/api/notifications/read')
    await api.post(
      `/api/notifications/${encodeURIComponent(theirs[0].id)}/read`,
    )
    expect(
      (
        await api.delete(
          `/api/notifications/${encodeURIComponent(theirs[0].id)}`,
        )
      ).status(),
    ).toBe(404)
    expect(
      (await (await api.delete('/api/notifications')).json()).data,
    ).toEqual({ removed: 0 })
    const after = (await (await request.get('/api/notifications')).json())
      .data as { readAt: number | null }[]
    expect(after).toHaveLength(3)
    expect(after.every((n) => n.readAt === null)).toBe(true)

    // The page: no card, no pop-up, no dot on the bell.
    const page = await context.newPage()
    await page.goto('/songs')
    await expect(page.getByTestId('sidebar-notifications-bell')).toBeVisible()
    await expect(page.getByTestId('notification-popup')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-notifications-dot')).toHaveCount(0)
    await page.getByTestId('sidebar-notifications-bell').click()
    await expect(page).toHaveURL(/\/notifications$/)
    await expect(page.getByText('No notifications yet.')).toBeVisible()
    await expect(page.getByTestId('notification-songs-pending')).toHaveCount(0)
    await expect(page.getByTestId('notification-songs-synced')).toHaveCount(0)
    await expect(page.getByTestId('notification-app-update')).toHaveCount(0)
    await expect(page.getByTestId('notification-sync-now')).toHaveCount(0)
    await context.close()
  })

  test('an admin gets them, and Sync now syncs the waiting song', async ({
    page,
  }) => {
    await page.goto('/notifications')
    await expect(page.getByTestId('notification-songs-synced')).toContainText(
      first.title,
    )
    await expect(page.getByTestId('notification-app-update')).toContainText(
      'v99.0.0',
    )
    const pending = page.getByTestId('notification-songs-pending')
    await expect(pending).toContainText(waiting.title)
    await expect(
      pending.getByTestId('notification-sync-settings'),
    ).toBeVisible()
    await pending.getByTestId('notification-sync-now').click()
    await expect(pending)
      .toHaveCount(0)
      .catch(async (error: Error) => {
        const updates = await page.request.get('/api/song-sources/updates')
        throw new Error(
          `${error.message}\nThe sync, as the server tells it: ${await updates.text()}\nThe page: ${await page.locator('body').innerText()}`,
        )
      })
    await expect(
      page.getByTestId('notification-songs-synced').first(),
    ).toContainText(waiting.title)
    await expect(page.getByText(/Forbidden/)).toHaveCount(0)
  })
})
