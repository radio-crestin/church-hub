import { expect, test } from '@playwright/test'

/**
 * The "New Song" button on the songs page is gated by `songs.create`:
 * a user without that permission can't see it (and the /songs/new route + the
 * POST /api/songs endpoint reject creation server-side too).
 */

const NEW_SONG = /^(add song|adaugă cântare)$/i

test.describe('Song create permission', () => {
  test('only a user with songs.create sees New Song, and the server refuses the others', async ({
    page,
    browser,
    request,
  }, testInfo) => {
    await page.goto('/songs')
    await expect(page.getByRole('button', { name: NEW_SONG })).toBeVisible({
      timeout: 10000,
    })

    const baseURL = testInfo.project.use.baseURL as string
    const create = await request.post('/api/users', {
      data: {
        name: `E2E NoCreate ${Date.now()}`,
        permissions: ['songs.view'],
      },
    })
    const userId = (await create.json()).data.user.id as number

    const ctx = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    })
    const limited = await ctx.newPage()

    try {
      // Sign in as the limited user (passwordless, allowed from localhost).
      const ok = await limited.request.post('/api/auth/login', {
        data: { userId },
      })
      expect(ok.ok()).toBeTruthy()

      await limited.goto('/songs')
      await limited.waitForLoadState('networkidle')
      // The songs page loads (songs.view) but the New Song button is hidden.
      await expect(limited.getByRole('button', { name: NEW_SONG })).toHaveCount(
        0,
      )
      const denied = await limited.request.post('/api/songs', {
        data: { title: `E2E Denied ${Date.now()}`, slides: [] },
      })
      expect(denied.status()).toBe(403)
    } finally {
      await ctx.close()
      await request.delete(`/api/users/${userId}`)
    }
  })
})
