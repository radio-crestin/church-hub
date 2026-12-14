import { expect, test } from '@playwright/test'

import { PUBLIC_ACCOUNT } from '../../server/src/service/users/defaultAccounts'
import en from '../src/i18n/locales/en/presentation.json' with { type: 'json' }

/**
 * A user who may not see the screens (the Public account every PC has:
 * songs and the Bible, no `displays.view`) opens a song: the app asks for
 * no screen at all (each ask was a 403, retried, and asked again on every
 * library change), the loading page leaves as soon as the page is drawn
 * instead of at its 10 s cap, and the preview says why it is empty.
 */

const NAME = `E2E Public-like ${Date.now()}`

test.describe('A user who may not see the screens', () => {
  let userId = 0

  test.beforeAll(async ({ request }) => {
    const created = await request.post('/api/users', {
      data: { name: NAME, permissions: [...PUBLIC_ACCOUNT.permissions] },
    })
    expect(created.ok(), await created.text()).toBe(true)
    userId = (await created.json()).data.user.id
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/users/${userId}`)
  })

  test('opens a song at once, asks for no screen, and says why the preview is empty', async ({
    browser,
    request,
  }) => {
    const listed = await request.get('/api/songs?limit=1')
    const songId = (await listed.json()).data.songs[0].id as number
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
      locale: 'en-US',
    })
    const login = await context.request.post('/api/auth/login', {
      data: { userId },
    })
    expect(login.ok(), await login.text()).toBe(true)
    const page = await context.newPage()
    const screenAsks: string[] = []
    page.on('response', (response) => {
      const { pathname } = new URL(response.url())
      if (pathname.startsWith('/api/screens')) {
        screenAsks.push(`${response.status()} ${pathname}`)
      }
    })

    await page.goto(`/songs/${songId}`)
    // Nothing on the page waits (it was 7.4 s: four 403s, retried).
    await expect(page.locator('#loading-screen')).toBeHidden({
      timeout: 4_000,
    })
    await expect(page.getByTestId('live-preview-message')).toHaveText(
      en.livePreview.noScreenAccess,
    )
    await expect(page.locator('[data-app-pending]')).toHaveCount(0)

    // A while on the page: still no screen asked for.
    await page.waitForTimeout(3_000)
    expect(screenAsks).toEqual([])
    await context.close()
  })
})
