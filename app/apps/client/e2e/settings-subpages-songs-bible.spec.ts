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
  id: string
  path: string
  /** The page's test id, and a setting shown on it. */
  page: string
  setting: string
  status?: RegExp
}

const SONGS: Subpage[] = [
  {
    id: 'your-songs',
    path: '/settings/songs/your-songs',
    page: 'songs-settings-your-songs',
    setting: 'Song categories',
  },
  {
    id: 'get-songs',
    path: '/settings/songs/get-songs',
    page: 'songs-settings-get-songs',
    setting: 'Sources added by link',
    status: /^(No sources|1 source|\d+ sources)$/,
  },
  {
    id: 'share-songs',
    path: '/settings/songs/share-songs',
    page: 'songs-settings-share-songs',
    setting: 'Song export',
    status: /^(Not shared|1 share|\d+ shares)$/,
  },
  {
    id: 'song-search',
    path: '/settings/songs/song-search',
    page: 'songs-settings-song-search',
    setting: 'Search synonyms',
    status: /^AI search (on|off)$/,
  },
]

const BIBLE: Subpage[] = [
  {
    id: 'translations',
    path: '/settings/bible/translations',
    page: 'bible-settings-translations',
    setting: 'Download a translation',
    status: /^(No translations|1 translation|\d+ translations)$/,
  },
  {
    id: 'presenting',
    path: '/settings/bible/presenting',
    page: 'bible-settings-presenting',
    setting: 'Reading speed',
  },
  {
    id: 'search',
    path: '/settings/bible/search',
    page: 'bible-settings-search',
    setting: 'AI Bible search',
    status: /^AI search (on|off)$/,
  },
]

const DEVELOPER: Subpage[] = [
  {
    id: 'debugging',
    path: '/settings/developer/debugging',
    page: 'developer-settings-debugging',
    setting: 'Debug mode',
  },
  {
    id: 'api',
    path: '/settings/developer/api',
    page: 'developer-settings-api',
    setting: 'System API token',
  },
  {
    id: 'database',
    path: '/settings/developer/database',
    page: 'developer-settings-database',
    setting: 'Reset app settings',
  },
]

const ITEMS = [
  { id: 'songs', path: '/settings/songs', label: 'Songs', subpages: SONGS },
  { id: 'bible', path: '/settings/bible', label: 'Bible', subpages: BIBLE },
  {
    id: 'developer',
    path: '/settings/developer',
    label: 'Developer',
    subpages: DEVELOPER,
  },
]

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

for (const item of ITEMS) {
  test(`${item.label}: the overview lists its pages, with their state`, async ({
    page,
  }) => {
    await page.goto(item.path)
    const overview = page.getByTestId('settings-overview')
    await expect(overview.getByRole('heading', { level: 1 })).toHaveText(
      item.label,
    )
    const rows = overview.locator('[data-testid^="settings-overview-"]')
    await expect(rows).toHaveCount(item.subpages.length)
    for (const [index, { id, path, status }] of item.subpages.entries()) {
      const row = rows.nth(index)
      await expect(row).toHaveAttribute(
        'data-testid',
        `settings-overview-${id}`,
      )
      await expect(row).toHaveAttribute('href', path)
      if (status) {
        await expect(row.getByTestId('settings-subpage-status')).toHaveText(
          status,
        )
      }
    }
  })

  test(`${item.label}: each page opens from its own URL, with its settings, and leads back`, async ({
    page,
  }) => {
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
  })
}

test('the settings sidebar lists the pages of Songs and Bible under them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/settings/appearance')
  await expect(page.getByTestId('settings-subpages-songs')).toHaveCount(0)
  await expect(page.getByTestId('settings-subpages-bible')).toHaveCount(0)

  for (const item of ITEMS.slice(0, 2)) {
    await page.getByRole('link', { name: item.label, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${item.path}$`))
    const subpages = page.getByTestId(`settings-subpages-${item.id}`)
    await expect(subpages).toBeVisible()
    for (const { id, path } of item.subpages) {
      await expect(
        subpages.getByTestId(`settings-subpage-${id}`),
      ).toHaveAttribute('href', path)
    }

    const last = item.subpages.at(-1)
    if (!last) throw new Error(`${item.id} has no subpages`)
    const link = subpages.getByTestId(`settings-subpage-${last.id}`)
    await link.click()
    await expect(page).toHaveURL(new RegExp(`${last.path}$`))
    await expect(page.getByTestId(last.page)).toBeVisible()
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
})

test('the settings search finds a setting inside a subpage and opens it there', async ({
  page,
}) => {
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

test('what to set up again after a restore links to the Songs page holding it', async ({
  page,
}) => {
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
  await expect(reset.locator('[data-feature="song-sources"]')).toHaveAttribute(
    'href',
    '/settings/songs/share-songs',
  )
  await reset.locator('[data-feature="ai-search"]').click()
  await expect(page).toHaveURL(/\/settings\/songs\/song-search$/)
  await expect(page.getByTestId('songs-settings-song-search')).toBeVisible()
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
