import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * A song on a phone shows its slides alone: the header at the top, the slides
 * with the live one marked, and the tab bar under them, always. No big
 * preview: while anything is live, a low bar docked above the tab bar holds a
 * small picture of it and previous / hide / next as icons, on the song, the
 * songs list and the Bible, whichever tab is open. Its versions are a second tab beside the lyrics. A computer keeps its
 * preview. The phone's menu opens from the button at the left of every top
 * bar, or with a swipe from the left edge.
 */

const PHONES = [
  { name: 'iPhone', width: 390, height: 844 },
  { name: 'Android', width: 360, height: 780 },
]

const VERSE_COUNT = 12
const VERSES = Array.from(
  { length: VERSE_COUNT },
  (_, i) =>
    `<p>Strofa ${i + 1} rândul unu</p><p>rândul doi</p><p>rândul trei</p><p>rândul patru</p>`,
)

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Song on a phone ${Date.now()}`,
      slides: VERSES.map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

async function presentedSlideIndex(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  return state.isHidden ? null : state.temporaryContent?.data?.currentSlideIndex
}

/** The slide of `songId` on the screens, or null when it is not up. */
async function liveSongSlide(request: APIRequestContext, songId: number) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  const content = state.temporaryContent
  return state.isHidden || content?.data?.songId !== songId
    ? null
    : content.data.currentSlideIndex
}

/** A control's visible text, its accessible name aside. */
async function visibleText(page: Page, testId: string) {
  return (await page.getByTestId(testId).innerText()).trim()
}

async function topOf(page: Page, testId: string) {
  return Math.round((await page.getByTestId(testId).boundingBox())?.y ?? -1)
}

test.describe('A song on a phone', () => {
  let songId: number

  test.beforeEach(async ({ request }) => {
    songId = await createSong(request)
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  for (const phone of PHONES) {
    test(`on an ${phone.name} (${phone.width} wide): header, slides, controls and tab bar, no preview`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize({ width: phone.width, height: phone.height })
      await page.goto(`/songs/${songId}`)

      const live = page.getByTestId('song-slide-0')
      await expect(live).toHaveAttribute('aria-current', 'true', {
        timeout: 15000,
      })
      await expect(live).toBeInViewport()
      await expect(page.getByTestId('song-back')).toBeInViewport()
      await expect(page.getByTestId('song-phone-controls')).toBeInViewport()
      await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()
      await expect(page.getByTestId('mobile-tab-songs')).toHaveAttribute(
        'aria-current',
        'page',
      )
      // Nothing else: no preview, no tabs of side panels.
      await expect(page.getByTestId('live-preview')).toHaveCount(0)
      await expect(page.getByTestId('song-phone-stage')).toHaveCount(0)
      await expect(page.getByTestId('workspace-pinned')).toHaveCount(0)
      // The collapsed preview sits in the bar: a small picture of what is
      // live, then previous / hide / next as icons with spoken names only.
      await expect(page.getByTestId('song-phone-live-thumbnail')).toBeVisible()
      for (const id of ['song-phone-prev', 'song-phone-next']) {
        expect(await visibleText(page, id)).toBe('')
        const box = await page.getByTestId(id).boundingBox()
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
      }
      await expect(page.getByTestId('song-phone-prev')).toHaveAccessibleName(
        /Anterior|Previous/,
      )
      await expect(page.getByTestId('song-phone-next')).toHaveAccessibleName(
        /Următor|Next/,
      )
      // One low row.
      const bar = await page.getByTestId('song-phone-controls').boundingBox()
      expect(bar?.height ?? 0).toBeLessThanOrEqual(58)
      await expect(page.locator('[data-testid^="workspace-tab-"]')).toHaveCount(
        0,
      )

      // The controls sit right above the tab bar, which ends the screen.
      const controls = await page
        .getByTestId('song-phone-controls')
        .boundingBox()
      const tabBarTop = await topOf(page, 'mobile-tab-bar')
      expect(Math.round((controls?.y ?? 0) + (controls?.height ?? 0))).toBe(
        tabBarTop,
      )
      const headerTop = await topOf(page, 'song-back')

      // Scrolled to the last verse, only the slides move.
      const last = page.getByTestId(`song-slide-${VERSE_COUNT - 1}`)
      await expect(last).not.toBeInViewport()
      await page.getByTestId('song-phone-slides').hover()
      await page.mouse.wheel(0, 5000)
      await expect(last).toBeInViewport()
      expect(await topOf(page, 'mobile-tab-bar')).toBe(tabBarTop)
      expect(await topOf(page, 'song-back')).toBe(headerTop)
      await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()
      expect(
        await page
          .locator('[data-page-scroll]')
          .evaluate((area) => area.scrollTop),
      ).toBe(0)

      // A tapped verse goes to the screens (no slide waits staged).
      await last.click()
      await expect
        .poll(() => presentedSlideIndex(request))
        .toBe(VERSE_COUNT - 1)
      await expect(last).toHaveAttribute('aria-current', 'true')

      // Back up through the controls: the live verse is followed into view.
      await page.getByTestId('song-phone-prev').click()
      await expect
        .poll(() => presentedSlideIndex(request))
        .toBe(VERSE_COUNT - 2)
      for (let i = VERSE_COUNT - 3; i >= 0; i--) {
        await page.getByTestId('song-phone-prev').click()
        await expect
          .poll(() => presentedSlideIndex(request), { timeout: 10000 })
          .toBe(i)
      }
      await expect(live).toHaveAttribute('aria-current', 'true')
      await expect(live).toBeInViewport()

      await page.getByTestId('song-phone-hide').click()
      await expect.poll(() => presentedSlideIndex(request)).toBeNull()
      // Nothing live: no bar at all, the slides reach the tab bar.
      await expect(page.getByTestId('song-phone-controls')).toHaveCount(0)
    })
  }

  test('with something else live, a small picture of it opens the control room', async ({
    page,
    request,
  }) => {
    const otherId = await createSong(request)
    try {
      await request.post('/api/presentation/temporary-song', {
        data: { songId: otherId, slideIndex: 0 },
      })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.addInitScript(() => {
        window.localStorage.setItem('church-hub-language', 'ro')
      })
      await page.goto(`/songs/${songId}`)
      const thumbnail = page.getByTestId('song-phone-live-thumbnail')
      await expect(thumbnail).toBeVisible({ timeout: 15000 })
      await expect(thumbnail).toHaveAccessibleName('Deschide proiecția')
      await expect(page.getByTestId('song-slide-0')).not.toHaveAttribute(
        'aria-current',
        'true',
      )
      // The controls beside it move what is live, without opening anything.
      await page.getByTestId('song-phone-next').click()
      await expect.poll(() => liveSongSlide(request, otherId)).toBe(1)
      await page.getByTestId('song-phone-prev').click()
      await expect.poll(() => liveSongSlide(request, otherId)).toBe(0)
      await page.getByTestId('song-phone-hide').click()
      await expect.poll(() => presentedSlideIndex(request)).toBeNull()
      await expect(thumbnail).toHaveCount(0)
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))

      await request.post('/api/presentation/temporary-song', {
        data: { songId: otherId, slideIndex: 1 },
      })
      await thumbnail.click()
      await expect(page).toHaveURL(/\/present/)
    } finally {
      await request.delete(`/api/songs/${otherId}`).catch(() => {})
    }
  })

  test("the song's versions are a second tab beside its lyrics", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => {
      window.localStorage.setItem('church-hub-language', 'ro')
    })
    await page.goto(`/songs/${songId}`)
    const lyrics = page.getByTestId('song-phone-tab-slides')
    const versions = page.getByTestId('song-phone-tab-versions')
    await expect(lyrics).toHaveText('Versuri', { timeout: 15000 })
    await expect(versions).toHaveText('Versiuni')
    await expect(lyrics).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('song-slide-0')).toBeVisible()

    await versions.click()
    await expect(versions).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('song-phone-versions')).toBeVisible()
    await expect(page.getByTestId('song-slide-0')).toHaveCount(0)
    // The controls and the tab bar stay.
    await expect(page.getByTestId('song-phone-controls')).toBeInViewport()
    await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()

    await lyrics.click()
    await expect(page.getByTestId('song-slide-0')).toBeVisible()
  })

  test('the collapsed preview stays docked at the bottom on the songs list and the Bible, whichever tab is open', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => {
      window.localStorage.setItem('church-hub-language', 'ro')
    })
    const tabBarTop = async () =>
      Math.round(
        (await page.getByTestId('mobile-tab-bar').boundingBox())?.y ?? 0,
      )
    const expectDocked = async (bar: string, prefix: string) => {
      const box = await page.getByTestId(bar).boundingBox()
      expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(
        await tabBarTop(),
      )
      await expect(page.getByTestId(`${prefix}-live-thumbnail`)).toBeVisible()
      expect(await visibleText(page, `${prefix}-next`)).toBe('')
      await expect(page.getByTestId('live-preview')).toHaveCount(0)
    }

    // The songs list and its tabs: the live strip, the same low row.
    await page.goto('/songs?fromSong=true')
    await expect(page.getByTestId('mobile-live-strip')).toBeVisible({
      timeout: 15000,
    })
    for (const tab of ['bookmarks', 'schedules']) {
      await page.getByTestId(`workspace-tab-${tab}`).click()
      await expectDocked('mobile-live-strip', 'mobile-live-strip')
    }
    await page.getByTestId('mobile-live-strip-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
    await page.getByTestId('mobile-live-strip-prev').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(0)

    // The Bible and its tabs: its own bar, collapsed the same way.
    await page.goto('/bible')
    await expect(page.getByTestId('bible-phone-controls')).toBeVisible({
      timeout: 15000,
    })
    for (const tab of ['history', 'bookmarks', 'programs', 'navigation']) {
      await page.getByTestId(`workspace-tab-${tab}`).click()
      await expectDocked('bible-phone-controls', 'bible-phone')
    }
    await page.getByTestId('bible-phone-next').click()
    await expect.poll(() => presentedSlideIndex(request)).toBe(1)
  })

  test('a computer keeps the preview', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/songs/${songId}`)
    await expect(page.getByTestId('live-preview')).toBeVisible({
      timeout: 15000,
    })
    await expect(page.getByTestId('song-slide-0')).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(page.getByTestId('song-phone-slides')).toHaveCount(0)
  })
})

/** A finger dragged across the screen, in steps, as the browser reports it. */
async function swipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const cdp = await page.context().newCDPSession(page)
  const steps = 8
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [from],
  })
  for (let step = 1; step <= steps; step++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: from.x + ((to.x - from.x) * step) / steps,
          y: from.y + ((to.y - from.y) * step) / steps,
        },
      ],
    })
  }
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await cdp.detach()
}

test.describe('The menu on a phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  const menu = (page: Page) => page.getByTestId('main-sidebar')
  const isOpen = async (page: Page) =>
    (await menu(page).getAttribute('data-open')) === 'true' &&
    Math.round((await menu(page).boundingBox())?.x ?? -1) === 0

  test('a menu button sits at the left of every top bar, before the way back', async ({
    page,
    request,
  }) => {
    const songId = await createSong(request)
    try {
      for (const path of ['/songs', '/bible', `/songs/${songId}`]) {
        await page.goto(path)
        const button = page.getByTestId('phone-menu-button')
        await expect(button).toBeVisible({ timeout: 15000 })
        const box = await button.boundingBox()
        // At the left, in the top bar.
        expect(box?.x ?? 99).toBeLessThan(24)
        expect(box?.y ?? 999).toBeLessThan(80)
        if (path.startsWith('/songs/')) {
          const back = await page.getByTestId('song-back').boundingBox()
          expect(box?.x ?? 0).toBeLessThan(back?.x ?? 0)
        }
      }
      // The tab bar keeps "More" at its right end.
      const more = await page.getByTestId('mobile-tab-more').boundingBox()
      expect(Math.round((more?.x ?? 0) + (more?.width ?? 0))).toBe(390)

      // The button opens the menu, focus goes in, Escape closes it and gives
      // the focus back.
      const button = page.getByTestId('phone-menu-button')
      await button.click()
      await expect.poll(() => isOpen(page)).toBe(true)
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await expect
        .poll(() =>
          menu(page).evaluate((aside) =>
            aside.contains(document.activeElement),
          ),
        )
        .toBe(true)
      await page.keyboard.press('Escape')
      await expect(menu(page)).toHaveAttribute('data-open', 'false')
      await expect(button).toBeFocused()
      // Escape belonged to the menu: the song page is still open.
      await expect(page).toHaveURL(new RegExp(`/songs/${songId}`))
    } finally {
      await request.delete(`/api/songs/${songId}`)
    }
  })

  test('a swipe from the left edge opens it, a swipe back or a tap outside closes it', async ({
    page,
  }) => {
    await page.goto('/songs')
    await expect(page.getByTestId('mobile-tab-more')).toBeVisible({
      timeout: 15000,
    })
    // Closed, it is out of the way: off screen and out of the tab order.
    await expect(menu(page)).toHaveAttribute('data-open', 'false')
    expect(
      await menu(page).evaluate((aside) => (aside as HTMLElement).inert),
    ).toBe(true)

    // Up and down from the edge, or sideways from the middle: still closed.
    await swipe(page, { x: 10, y: 400 }, { x: 20, y: 150 })
    await swipe(page, { x: 150, y: 400 }, { x: 350, y: 400 })
    await page.waitForTimeout(400)
    expect(await isOpen(page)).toBe(false)

    await swipe(page, { x: 8, y: 400 }, { x: 260, y: 410 })
    await expect.poll(() => isOpen(page)).toBe(true)

    await swipe(page, { x: 250, y: 400 }, { x: 20, y: 405 })
    await expect(menu(page)).toHaveAttribute('data-open', 'false')

    await swipe(page, { x: 8, y: 400 }, { x: 260, y: 410 })
    await expect.poll(() => isOpen(page)).toBe(true)
    await page
      .getByTestId('sidebar-overlay')
      .click({ position: { x: 370, y: 400 } })
    await expect(menu(page)).toHaveAttribute('data-open', 'false')
  })
})
