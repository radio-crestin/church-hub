import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Settings › Songs in four plain groups (your songs, get songs, share songs,
 * search), with everything a church does to share songs on it: subscribing
 * to a shared library, sharing its own songs, and sending songs to the
 * Church Hub Library. The S3 bucket waits folded away.
 */

/** Each group's stable id (a future subpage) and its title. */
const GROUPS = [
  ['your-songs', 'Your songs'],
  ['get-songs', 'Get songs'],
  ['share-songs', 'Share songs'],
  ['song-search', 'Search'],
] as const

test.describe('Songs settings groups', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test('shows the four groups in order, each with its cards', async ({
    page,
  }) => {
    await page.goto('/settings/songs')

    const headings = page.getByRole('heading', { level: 2 }).filter({
      hasText: new RegExp(`^(${GROUPS.map(([, title]) => title).join('|')})$`),
    })
    await expect(headings).toHaveText(GROUPS.map(([, title]) => title))
    for (const [id, title] of GROUPS) {
      const group = page.getByRole('region', { name: title, exact: true })
      await expect(group).toHaveAttribute('id', id)
      await expect(group).toHaveAttribute('data-testid', `songs-settings-${id}`)
    }

    const yours = page.getByTestId('songs-settings-your-songs')
    await expect(
      yours.getByRole('heading', { name: 'Song Categories' }),
    ).toBeVisible()
    await expect(
      yours.getByRole('heading', { name: 'Import & Export Songs' }),
    ).toBeVisible()

    const receive = page.getByTestId('songs-settings-get-songs')
    await expect(receive.getByTestId('library-catalog')).toBeVisible()
    await expect(
      receive.getByRole('heading', { name: 'Sources from links' }),
    ).toBeVisible()
    await expect(receive.getByTestId('song-updates-settings')).toBeVisible()

    const share = page.getByTestId('songs-settings-share-songs')
    await expect(share.getByTestId('share-my-songs')).toBeVisible()
    await expect(share.getByTestId('submit-to-library-section')).toBeVisible()
    await expect(
      share.getByRole('heading', { name: 'Song file', exact: true }),
    ).toBeVisible()

    // The S3 bucket is folded until asked for.
    const ownStorage = share.getByRole('button', {
      name: /Share through your own S3 storage/,
    })
    await expect(ownStorage).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByLabel('S3 endpoint')).toHaveCount(0)
    await ownStorage.click()
    await expect(ownStorage).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByLabel('S3 endpoint')).toBeVisible()

    const search = page.getByTestId('songs-settings-song-search')
    await expect(
      search.getByRole('heading', { name: 'Search Synonyms' }),
    ).toBeVisible()
  })

  test('subscribes to a shared library from the catalog', async ({ page }) => {
    const manifestUrl = 'https://example.org/youth/manifest.json'
    await page.route('**/api/song-sources/catalog', (route) =>
      route.fulfill({
        json: {
          data: [
            {
              sourceId: 'e2e-youth',
              name: 'Youth songs',
              publisher: 'Emanuel Church',
              songCount: 12,
              updatedAt: '2026-12-01',
              manifestUrl,
            },
          ],
        },
      }),
    )
    const added: string[] = []
    await page.route('**/api/song-sources', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      added.push(route.request().postDataJSON().url)
      return route.fulfill({
        status: 201,
        json: {
          data: {
            id: 'link-e2e-youth',
            name: 'Youth songs',
            categoryName: 'Youth songs',
            format: 'song-bundle-file',
            url: manifestUrl,
            origin: 'link',
          },
        },
      })
    })

    await page.goto('/settings/songs')
    const catalog = page
      .getByTestId('songs-settings-get-songs')
      .getByTestId('library-catalog')
    await expect(catalog).toContainText('Emanuel Church · 12 songs')
    await catalog.getByRole('button', { name: 'Add' }).click()
    await expect.poll(() => added).toEqual([manifestUrl])
  })

  test('sends picked songs to the Church Hub Library', async ({
    page,
    request,
  }) => {
    const title = `Library Pick ${Date.now()}`
    const created = await request.post('/api/songs', {
      data: { title, slides: [{ content: `<p>${title}</p>`, sortOrder: 0 }] },
    })
    expect(created.status()).toBe(201)
    const songId = (await created.json()).data.id as number

    const sent: unknown[] = []
    await page.route('**/api/song-library-submissions', (route) => {
      sent.push(route.request().postDataJSON())
      return route.fulfill({ json: { data: { batchId: 'b1', submitted: 1 } } })
    })

    try {
      await page.goto('/settings/songs')
      await page
        .getByTestId('submit-to-library-section')
        .getByRole('button', { name: 'Choose songs to send' })
        .click()
      const dialog = page.getByTestId('submit-to-library-dialog')
      await expect(dialog).toBeVisible()
      await dialog.getByTestId('submit-to-library-search').fill(title)
      await dialog
        .getByTestId('submit-to-library-results')
        .getByLabel(title)
        .check()
      await dialog
        .getByRole('button', { name: 'Submit 1 song', exact: true })
        .click()
      await expect(page.getByText('1 song sent. Thank you!')).toBeVisible()
      expect(sent).toEqual([{ songIds: [songId], categoryIds: [], note: '' }])
    } finally {
      await request.delete(`/api/songs/${songId}`)
    }
  })
})
