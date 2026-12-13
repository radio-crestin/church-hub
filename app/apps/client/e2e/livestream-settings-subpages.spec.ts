import { expect, test } from '@playwright/test'

/**
 * Settings › Live Stream is an overview of its settings pages (stream
 * source, YouTube, OBS, audio mixer, scenes, HLS & S3), each with its own URL, its state on the overview, a
 * place in the settings sidebar under Live Stream, and a link back.
 */

const SUBPAGES = [
  {
    id: 'source',
    path: '/settings/livestream/source',
    page: 'stream-source-page',
    status: /^(OBS → YouTube|OBS → Church Hub|Camera|Cameră)$/,
  },
  {
    id: 'youtube',
    path: '/settings/livestream/youtube',
    page: 'youtube-settings-page',
    status: /^(Not connected|Neconectat|Connected|Conectat)/,
  },
  {
    id: 'obs',
    path: '/settings/livestream/obs',
    page: 'obs-settings-page',
    status: /^(Not connected|Neconectat|Connecting…|Se conectează…)$/,
  },
  {
    id: 'mixer',
    path: '/settings/livestream/mixer',
    page: 'mixer-settings-page',
    status:
      /^(Off|Oprit|Connected|Conectat|Not answering|No response|Nu răspunde)$/,
  },
  {
    id: 'scenes',
    path: '/settings/livestream/scenes',
    page: 'scenes-settings-page',
    status: /^\d+ /,
  },
  {
    id: 'hls',
    path: '/settings/livestream/hls',
    page: 'hls-settings-page',
    status: /^(Off|Oprit|On|Pornit)$/,
  },
] as const

test('the overview lists every settings page with its state', async ({
  page,
}) => {
  await page.goto('/settings/livestream')
  const overview = page.getByTestId('settings-overview')
  await expect(overview.getByRole('heading', { level: 1 })).toHaveText(
    /^(Livestream|Transmisiune live)$/,
  )
  for (const { id, path, status } of SUBPAGES) {
    const row = overview.getByTestId(`settings-overview-${id}`)
    await expect(row).toHaveAttribute('href', path)
    await expect(row.getByTestId('settings-subpage-status')).toHaveText(status)
  }
})

test('each settings page opens from its own URL and leads back', async ({
  page,
}) => {
  for (const { path, page: testId } of SUBPAGES) {
    await page.goto(path)
    await expect(page.getByTestId(testId)).toBeVisible()
    const back = page.getByTestId('settings-back')
    await expect(back).toHaveText(/^(Livestream|Transmisiune live)$/)
    await back.click()
    await expect(page).toHaveURL(/\/settings\/livestream$/)
    await expect(page.getByTestId('settings-overview')).toBeVisible()
  }

  // The settings themselves are there, e.g. OBS's password.
  await page.goto('/settings/livestream/obs')
  await expect(page.getByTestId('obs-settings-access')).toBeVisible()
})

test('the settings sidebar lists the pages under Live Stream', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/settings/appearance')
  const subpages = page.getByTestId('settings-subpages-livestream')
  await expect(subpages).toHaveCount(0)

  await page.goto('/settings/livestream')
  await expect(subpages).toBeVisible()
  for (const { id, path } of SUBPAGES) {
    await expect(
      subpages.getByTestId(`settings-subpage-${id}`),
    ).toHaveAttribute('href', path)
  }

  await subpages.getByTestId('settings-subpage-obs').click()
  await expect(page).toHaveURL(/\/settings\/livestream\/obs$/)
  await expect(page.getByTestId('obs-settings-page')).toBeVisible()
  await expect(subpages.getByTestId('settings-subpage-obs')).toHaveAttribute(
    'aria-current',
    'page',
  )

  // The chevron folds them away and brings them back.
  const toggle = page.getByTestId('settings-subpages-toggle-livestream')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(subpages).toHaveCount(0)
  await toggle.click()
  await subpages.getByTestId('settings-subpage-scenes').click()
  await expect(page).toHaveURL(/\/settings\/livestream\/scenes$/)
})

test('the settings search finds what is on a Live Stream settings page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/settings/appearance')
  await page.getByTestId('settings-search').fill('Set up OBS once')
  const results = page.getByTestId('settings-search-results')
  await expect(results).toContainText(/(Livestream|Transmisiune live) › OBS/)
  await page.getByTestId('settings-search').press('Enter')
  await expect(page).toHaveURL(/\/settings\/livestream\/obs$/)
})

test('on a phone, Settings drills down to a page and back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')
  await page
    .getByRole('link', { name: /^(Livestream|Transmisiune live)$/ })
    .first()
    .click()
  await expect(page).toHaveURL(/\/settings\/livestream$/)
  const overview = page.getByTestId('settings-overview')
  await expect(overview).toBeVisible()

  await overview.getByTestId('settings-overview-youtube').click()
  await expect(page).toHaveURL(/\/settings\/livestream\/youtube$/)
  await expect(page.getByTestId('youtube-settings-page')).toBeVisible()
  // Full screen: the settings list is out of the way.
  await expect(page.getByTestId('settings-search')).toBeHidden()

  await page.getByTestId('settings-back').click()
  await expect(page).toHaveURL(/\/settings\/livestream$/)
  await page
    .getByRole('button', { name: /^(Back to Settings|Înapoi la Setări)$/ })
    .click()
  await expect(page).toHaveURL(/\/settings\/?$/)
})
