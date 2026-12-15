import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The songs pages on a phone (CH-045): a tab bar at the bottom, Marcaje and
 * Programe as tabs on the list, and what is live reachable from any page. A
 * song's own page on a phone: mobile-song-page.spec.ts.
 */

const PHONE = { width: 390, height: 844 }

const VERSES = [1, 2, 3, 4].map(
  (n) =>
    `<p>Strofa ${n} rândul unu</p><p>rândul doi</p><p>rândul trei</p><p>rândul patru</p><p>rândul cinci</p><p>rândul șase</p>`,
)

async function createSong(request: APIRequestContext, title: string) {
  const response = await request.post('/api/songs', {
    data: {
      title,
      slides: VERSES.map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

async function onPhone(page: Page) {
  await page.setViewportSize(PHONE)
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
  })
}

test.describe('Songs on a phone', () => {
  let songId: number
  const title = `E2E Mobil ${Date.now()}`

  test.beforeEach(async ({ request }) => {
    songId = await createSong(request, title)
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  test('the tab bar leads to every page, and only on a phone', {
    tag: '@smoke',
  }, async ({ page }) => {
    await onPhone(page)
    await page.goto('/songs?fromSong=true')
    const tabs = page.getByTestId('mobile-tab-bar')
    await expect(tabs).toBeInViewport()
    for (const id of ['songs', 'bible', 'schedules', 'present', 'more']) {
      await expect(page.getByTestId(`mobile-tab-${id}`)).toBeVisible()
    }
    await expect(page.getByTestId('mobile-tab-songs')).toHaveAttribute(
      'aria-current',
      'page',
    )

    await page.getByTestId('mobile-tab-bible').click()
    await expect(page).toHaveURL(/\/bible/)

    // "Mai mult" opens the full menu, with the pages that have no tab.
    await page.getByTestId('mobile-tab-more').click()
    await expect
      .poll(
        async () => (await page.getByTestId('main-sidebar').boundingBox())?.x,
      )
      .toBe(0)

    await page.setViewportSize({ width: 1400, height: 900 })
    await expect(tabs).toBeHidden()
  })
})
