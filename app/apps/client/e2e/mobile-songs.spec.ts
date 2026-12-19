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

  test('the tab bar leads to every page, and only on a phone', {
    tag: '@smoke',
  }, async ({ page }) => {
    await onPhone(page)
    await page.goto('/songs?fromSong=true')
    const tabs = page.getByTestId('mobile-tab-bar')
    await expect(tabs).toBeInViewport()
    for (const id of ['songs', 'bible', 'chat', 'present', 'music']) {
      await expect(page.getByTestId(`mobile-tab-${id}`)).toBeVisible()
    }
    await expect(page.getByTestId('mobile-tab-songs')).toHaveAttribute(
      'aria-current',
      'page',
    )

    await page.getByTestId('mobile-tab-bible').click()
    await expect(page).toHaveURL(/\/bible/)

    // Music has the last tab (CH-319), "Mai multe" is gone.
    await expect(page.getByTestId('mobile-tab-more')).toHaveCount(0)
    await page.getByTestId('mobile-tab-music').click()
    await expect(page).toHaveURL(/\/music/)
    await expect(page.getByTestId('mobile-tab-music')).toHaveAttribute(
      'aria-current',
      'page',
    )

    // The menu button at the top left opens the full menu, with the pages
    // that have no tab.
    await page.getByTestId('phone-menu-button').click()
    await expect
      .poll(
        async () => (await page.getByTestId('main-sidebar').boundingBox())?.x,
      )
      .toBe(0)

    await page.setViewportSize({ width: 1400, height: 900 })
    await expect(tabs).toBeHidden()
  })

  test('every tab shows its whole name, "Control room" too', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE)
    await page.addInitScript(() => {
      window.localStorage.setItem('church-hub-language', 'en')
    })
    await page.goto('/songs?fromSong=true')
    await expect(page.getByTestId('mobile-tab-present')).toBeVisible()
    // The labels only: an unread count spills out of its icon on purpose.
    for (const label of await page
      .getByTestId('mobile-tab-bar')
      .locator('span.truncate')
      .filter({ hasText: /\S/ })
      .all()) {
      const clipped = await label.evaluate(
        (el) => el.scrollWidth > el.clientWidth,
      )
      expect(clipped, await label.innerText()).toBe(false)
    }
  })

  // The song page has no preview on a phone (mobile-song-page.spec.ts): what
  // is live stays in view as the marked verse and the bar's small picture.
  test('what is live stays in view while a lower verse is shown', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await page.goto(`/songs/${songId}`)
    const lastVerse = page.getByTestId('song-slide-3')
    await lastVerse.scrollIntoViewIfNeeded()
    await lastVerse.click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(3)

    await expect(lastVerse).toHaveAttribute('aria-current', 'true')
    await expect(lastVerse).toBeInViewport()
    await expect(page.getByTestId('song-phone-live-thumbnail')).toBeInViewport()
    await expect(page.getByTestId('song-phone-controls')).toBeInViewport()
    await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()

    await page.getByTestId('song-phone-prev').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(2)
    await expect(page.getByTestId('song-slide-2')).toBeInViewport()
    await page.getByTestId('song-phone-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(3)
    await page.getByTestId('song-phone-hide').click()
    await expect.poll(() => presentedSlideIndex(request)).toBeNull()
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
    // What is live is only its kind's icon, its title spoken and a tooltip.
    const content = page.getByTestId('mobile-live-strip-content')
    await expect(content).toHaveAccessibleName(title)
    await expect(content).toHaveAttribute('title', title)
    expect(await content.innerText()).toBe('')

    await page.getByTestId('mobile-live-strip-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
    // The icon opens the song, as its title did.
    await content.click()
    await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
    await page.goBack()
    await page.getByTestId('mobile-live-strip-hide').click()
    await expect.poll(() => presentedSlideIndex(request)).toBeNull()
    // The strip stays, its screen empty and Stop grey.
    await expect(strip).toBeVisible()
    await expect(page.getByTestId('mobile-live-strip-hide')).toBeDisabled()
  })
})
