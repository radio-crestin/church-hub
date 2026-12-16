import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * Settings › Songs, Bible and Developer are overviews of their pages, like
 * Live Stream: each page has its own URL, a place in the settings sidebar
 * under its item, a row on the overview (with its state where it has one),
 * and a link back; the settings search finds what is on them.
 */

interface Subpage {
  path: string
  /** The page's test id, and a setting shown on it. */
  page: string
  setting: string
}

const SONGS: Subpage[] = [
  {
    path: '/settings/songs/your-songs',
    page: 'songs-settings-your-songs',
    setting: 'Song categories',
  },
  {
    path: '/settings/songs/get-songs',
    page: 'songs-settings-get-songs',
    setting: 'Sources added by link',
  },
  {
    path: '/settings/songs/share-songs',
    page: 'songs-settings-share-songs',
    setting: 'Song export',
  },
  {
    path: '/settings/songs/song-search',
    page: 'songs-settings-song-search',
    setting: 'Search synonyms',
  },
]

const BIBLE: Subpage[] = [
  {
    path: '/settings/bible/translations',
    page: 'bible-settings-translations',
    setting: 'Download a translation',
  },
  {
    path: '/settings/bible/presenting',
    page: 'bible-settings-presenting',
    setting: 'Reading speed',
  },
  {
    path: '/settings/bible/search',
    page: 'bible-settings-search',
    setting: 'AI Bible search',
  },
]

const DEVELOPER: Subpage[] = [
  {
    path: '/settings/developer/debugging',
    page: 'developer-settings-debugging',
    setting: 'Debug mode',
  },
  {
    path: '/settings/developer/api',
    page: 'developer-settings-api',
    setting: 'System API token',
  },
  {
    path: '/settings/developer/database',
    page: 'developer-settings-database',
    setting: 'Reset app settings',
  },
]

const ITEMS = [
  { path: '/settings/songs', label: 'Songs', subpages: SONGS },
  { path: '/settings/bible', label: 'Bible', subpages: BIBLE },
  { path: '/settings/developer', label: 'Developer', subpages: DEVELOPER },
]

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

test("each Songs, Bible and Developer page opens from its URL and leads back; the search and the restore's to-do list find them", async ({
  page,
}) => {
  await test.step('each Songs, Bible and Developer page opens from its own URL, with its settings, and leads back', async () => {
    for (const item of ITEMS) {
      for (const { path, page: testId, setting } of item.subpages) {
        await page.goto(path)
        const subpage = page.getByTestId(testId)
        await expect(subpage).toBeVisible()
        await expect(
          subpage.getByText(setting, { exact: true }).first(),
        ).toBeVisible()
        const back = page.getByTestId('settings-back')
        await expect(back).toHaveText(item.label)
        await back.click()
        await expect(page).toHaveURL(new RegExp(`${item.path}$`))
        await expect(page.getByTestId('settings-overview')).toBeVisible()
      }
    }
  })
  await test.step("the settings search finds a setting in a subpage, and the restore's to-do list links to its page", async () => {
    await test.step('the settings search finds a setting inside a subpage and opens it there', async () => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/settings/appearance')
      const search = page.getByTestId('settings-search')

      await search.fill('reading speed')
      const results = page.getByTestId('settings-search-results')
      const result = results.getByRole('button', { name: /Reading speed/ })
      await expect(result).toContainText('Bible › Verse display')
      await result.click()
      await expect(page).toHaveURL(/\/settings\/bible\/presenting$/)
      const highlighted = page
        .getByTestId('settings-panel')
        .locator('[data-search-highlight]')
      await expect(highlighted).toHaveText('Reading speed')

      await search.fill('synonyms')
      await expect(results).toContainText('Songs › Search')
      await search.press('Enter')
      await expect(page).toHaveURL(/\/settings\/songs\/song-search$/)
    })
    await test.step('what to set up again after a restore links to the Songs page holding it', async () => {
      await page.route('**/api/secret-store', (route) =>
        route.fulfill({
          json: {
            data: {
              keptIn: 'file',
              locked: false,
              resetFeatures: ['song-sources', 'ai-search'],
            },
          },
        }),
      )
      await page.goto('/settings/developer/database')
      const reset = page.getByTestId('secret-store-reset')
      await expect(
        reset.locator('[data-feature="song-sources"]'),
      ).toHaveAttribute('href', '/settings/songs/share-songs')
      await reset.locator('[data-feature="ai-search"]').click()
      await expect(page).toHaveURL(/\/settings\/songs\/song-search$/)
      await expect(page.getByTestId('songs-settings-song-search')).toBeVisible()
    })
  })
})

test.describe('from another device on the church network', () => {
  const PASSWORD = 'subpages-lan-123'

  test('the database page, the computer running Church Hub only, is hidden and its URL leads to the overview', async ({
    browser,
    request,
  }) => {
    const name = `Subpages LAN ${Date.now()}`
    const created = await request.post('/api/users', {
      data: {
        name,
        permissions: ['settings.view', 'settings.edit'],
        password: PASSWORD,
      },
    })
    expect(created.ok()).toBe(true)
    const userId = (await created.json()).data.user.id as number

    const remote = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const page = await remote.newPage()
    try {
      await setAppLanguage(page, 'en')
      await page.goto(`${lanBaseUrl()}/settings/developer`)
      await page.getByRole('button', { name: new RegExp(name) }).click()
      await page.locator('#login-password').fill(PASSWORD)
      await page.getByRole('button', { name: 'Sign in' }).click()

      const overview = page.getByTestId('settings-overview')
      await expect(overview.getByRole('heading', { level: 1 })).toHaveText(
        'Developer',
      )
      await expect(
        overview.getByTestId('settings-overview-debugging'),
      ).toBeVisible()
      await expect(
        overview.getByTestId('settings-overview-database'),
      ).toHaveCount(0)

      // Opened by its address, a page loads in full: without a secure
      // context the app once failed there (no crypto.randomUUID).
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(`${lanBaseUrl()}/settings/developer/debugging`)
      await expect(
        page.getByTestId('developer-settings-debugging'),
      ).toBeVisible()
      expect(errors).toEqual([])

      await page.goto(`${lanBaseUrl()}/settings/developer/database`)
      await expect(page).toHaveURL(/\/settings\/developer$/)
      await expect(page.getByTestId('developer-settings-database')).toHaveCount(
        0,
      )
    } finally {
      await remote.close()
      await request.delete(`/api/users/${userId}`)
    }
  })
})
