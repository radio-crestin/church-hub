import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Curating the Church Hub Library left the app for the backend's admin
 * panel: no Settings page for it, no curator routes on the PC's server and
 * no `curate` Google sign-in. Submitting songs stays (song-library.spec.ts).
 */
test.describe('Church Hub Library curation is not in the app', () => {
  test.beforeEach(({ page }) => setAppLanguage(page, 'en'))

  test('Settings has no Church Hub Library page', async ({ page }) => {
    await page.goto('/settings/songs')
    await expect(
      page.getByRole('link', { name: 'Songs', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Church Hub Library', exact: true }),
    ).toHaveCount(0)
    await expect(page.locator('a[href="/settings/song-library"]')).toHaveCount(
      0,
    )

    await page.goto('/settings/song-library')
    await expect(page.getByTestId('song-library-settings')).toHaveCount(0)
    await expect(page.getByTestId('library-curator-sign-in')).toHaveCount(0)
  })

  test('the server has no curator routes and no curate sign-in', async ({
    request,
  }) => {
    for (const path of [
      '/api/song-library/curator',
      '/api/song-library/submissions',
      '/api/song-library/songs?q=hymn',
      '/api/song-library/featured',
    ]) {
      expect(`${path} ${(await request.get(path)).status()}`).toBe(
        `${path} 404`,
      )
    }
    const decision = await request.post(
      '/api/song-library/submissions/abc/decision',
      { data: { decision: 'rejected' } },
    )
    expect(decision.status()).toBe(404)
    const featured = await request.put('/api/song-library/featured', {
      data: { sources: [] },
    })
    expect(featured.status()).toBe(404)

    const signIn = await request.post('/api/sync/cloud/owner/sign-in', {
      data: { intent: 'curate' },
    })
    expect(signIn.status()).toBe(400)
  })
})
