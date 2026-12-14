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

async function presentedSlideIndex(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  return state.isHidden ? null : state.temporaryContent?.data?.currentSlideIndex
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

  test('the tab bar leads to every page, and only on a phone', async ({
    page,
  }) => {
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

  test('Marcaje and Programe are tabs on the songs list', async ({
    page,
    request,
  }) => {
    const marked = await request.post('/api/song-bookmarks', {
      data: { songId },
    })
    const bookmarkId = (await marked.json()).data.id as number
    await onPhone(page)
    await page.goto('/songs?fromSong=true')
    await page.getByTestId('workspace-tab-bookmarks').click()
    await expect(
      page.getByTestId('workspace-panel-bookmarks').getByText(title),
    ).toBeVisible()
    await page.getByTestId('workspace-tab-schedules').click()
    await expect(page.getByTestId('workspace-panel-schedules')).toBeVisible()
    await request.delete(`/api/song-bookmarks/${bookmarkId}`)
  })

  test('what is live can be moved on and hidden from another page', async ({
    page,
    request,
  }) => {
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await onPhone(page)
    // A page with no controls of its own (the Bible has its own bar).
    await page.goto('/schedules')
    const strip = page.getByTestId('mobile-live-strip')
    await expect(strip).toBeInViewport()
    await expect(strip.getByText(title)).toBeVisible()

    await page.getByTestId('mobile-live-strip-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
    await page.getByTestId('mobile-live-strip-hide').click()
    await expect.poll(() => presentedSlideIndex(request)).toBeNull()
    await expect(strip).toBeHidden()
  })
})
