import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * The Bible page on a phone (CH-046): no preview, only a small picture of
 * what is live beside previous / hide / next under the thumb while something
 * is; a searched reference scrolled into view with a button to show it, and
 * Istoric, Marcaje and Programe as tabs, as on a desktop.
 */

const PHONE = { width: 390, height: 844 }

async function onPhone(page: Page) {
  await page.setViewportSize(PHONE)
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
  })
}

/** The verse on the screens, as "Book chapter:verse", or null when hidden. */
async function presentedReference(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  const content = state.temporaryContent
  if (state.isHidden || content?.type !== 'bible') return null
  return `${content.data.bookName} ${content.data.chapter}:${content.data.currentVerseIndex + 1}`
}

/** The chapter's verses, apart from the same text in the preview. */
function verses(page: Page) {
  return page.getByTestId('bible-verses-scroll')
}

async function openGenesisOne(page: Page) {
  await page.goto('/bible')
  await page.getByRole('button', { name: 'Geneza', exact: true }).click()
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(verses(page).getByText('La început, Dumnezeu')).toBeVisible()
}

test.describe('The Bible on a phone', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
  })

  test('no preview: while a verse is live, a small one sits in the bottom bar with the controls', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await openGenesisOne(page)
    // Nothing live: no bar, no preview, only the tab bar.
    await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()
    await expect(page.getByTestId('bible-phone-controls')).toHaveCount(0)
    await expect(page.getByTestId('bible-phone-stage')).toHaveCount(0)
    await expect(page.getByTestId('live-preview')).toHaveCount(0)

    await verses(page).getByText('La început, Dumnezeu').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')

    // Live: the bar, above the tab bar, with a picture of what is live. It
    // stands in for the live strip.
    const bar = page.getByTestId('bible-phone-controls')
    await expect(bar).toBeInViewport()
    await expect(page.getByTestId('mobile-tab-bar')).toBeInViewport()
    await expect(page.getByTestId('mobile-live-strip')).toBeHidden()
    const thumbnail = page.getByTestId('bible-phone-live-thumbnail')
    await expect(thumbnail).toBeVisible()
    await expect(thumbnail).toHaveAccessibleName('Deschide proiecția')
    const barBox = await bar.boundingBox()
    const tabBarTop = (await page.getByTestId('mobile-tab-bar').boundingBox())
      ?.y
    expect(Math.round((barBox?.y ?? 0) + (barBox?.height ?? 0))).toBe(
      Math.round(tabBarTop ?? 0),
    )
    // The page's scrolling area ends above the bar: nothing hides under it.
    const scrollBottom = await page
      .locator('[data-page-scroll]')
      .evaluate((area) => area.getBoundingClientRect().bottom)
    expect(scrollBottom).toBeLessThanOrEqual((barBox?.y ?? 0) + 1)

    // The controls work from the bar, without leaving the page.
    await page.getByTestId('bible-phone-next').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:2')
    await page.getByTestId('bible-phone-prev').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')
    await expect(page).toHaveURL(/\/bible/)

    await page.getByTestId('bible-phone-hide').click()
    await expect.poll(() => presentedReference(request)).toBeNull()
    await expect(thumbnail).toHaveCount(0)
    // Hidden, the middle button shows the verse again.
    await page.getByTestId('bible-phone-project').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')

    // The picture opens the control room.
    await page.getByTestId('bible-phone-live-thumbnail').click()
    await expect(page).toHaveURL(/\/present/)
  })

  test('with a song live, the bar moves the song, as the control room does', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/songs', {
      data: {
        title: `E2E Bible bar song ${Date.now()}`,
        slides: [1, 2, 3].map((n) => ({
          content: `<p>Strofa ${n}</p>`,
          sortOrder: n - 1,
        })),
      },
    })
    const songId = (await created.json()).data.id as number
    const songSlide = async () => {
      const state = (
        await (await request.get('/api/presentation/state')).json()
      ).data
      return state.isHidden || state.temporaryContent?.type !== 'song'
        ? null
        : state.temporaryContent.data.currentSlideIndex
    }
    try {
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      await onPhone(page)
      await page.goto('/bible')
      const next = page.getByTestId('bible-phone-next')
      await expect(next).toBeEnabled({ timeout: 15000 })
      await next.click()
      await expect.poll(songSlide).toBe(1)
      await page.getByTestId('bible-phone-prev').click()
      await expect.poll(songSlide).toBe(0)
      await expect(page).toHaveURL(/\/bible/)
      await page.getByTestId('bible-phone-hide').click()
      await expect.poll(songSlide).toBeNull()
    } finally {
      await request.delete(`/api/songs/${songId}`).catch(() => {})
    }
  })

  test('with the keyboard up, the bar and the tab bar sit above it', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await openGenesisOne(page)
    await verses(page).getByText('La început, Dumnezeu').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')
    const KEYBOARD = 300
    const height = PHONE.height
    await page
      .getByPlaceholder(/Cauta|Caută/)
      .first()
      .focus()
    // What a phone's browser does for its keyboard: only the visual
    // viewport shrinks.
    await page.evaluate((keyboard) => {
      const viewport = window.visualViewport as VisualViewport
      Object.defineProperty(viewport, 'height', {
        configurable: true,
        get: () => window.innerHeight - keyboard,
      })
      viewport.dispatchEvent(new Event('resize'))
    }, KEYBOARD)
    const tabBar = page.getByTestId('mobile-tab-bar')
    await expect
      .poll(async () => {
        const box = await tabBar.boundingBox()
        return Math.round((box?.y ?? 0) + (box?.height ?? 0))
      })
      .toBe(height - KEYBOARD)
    const bar = await page.getByTestId('bible-phone-controls').boundingBox()
    expect(Math.round((bar?.y ?? 0) + (bar?.height ?? 0))).toBe(
      Math.round((await tabBar.boundingBox())?.y ?? 0),
    )
    // The search field stays in view, above the bars.
    const field = await page
      .getByPlaceholder(/Cauta|Caută/)
      .first()
      .boundingBox()
    expect((field?.y ?? 0) + (field?.height ?? 0)).toBeLessThanOrEqual(
      bar?.y ?? 0,
    )
  })

  test('a searched reference is scrolled into view and shown from the bar', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await page.goto('/bible')
    const search = page.getByPlaceholder(/Cauta|Caută/).first()
    // A typed reference opens on its own; Enter would show it as soon as it
    // has opened, so it is left out: the bar's button shows it instead.
    await search.fill('Ioan 3:16')

    const verse16 = verses(page).getByText(
      'Fiindcă atât de mult a iubit Dumnezeu',
    )
    await expect(verse16).toBeInViewport()
    // Not under the pinned tabs either.
    const pinnedBottom = await page
      .getByTestId('workspace-pinned')
      .evaluate((el) => el.getBoundingClientRect().bottom)
    const verseTop = (await verse16.boundingBox())?.y ?? 0
    expect(verseTop).toBeGreaterThanOrEqual(pinnedBottom - 1)

    await page.getByTestId('bible-phone-project').click()
    await expect.poll(() => presentedReference(request)).toBe('Ioan 3:16')
    await expect(page.getByTestId('bible-phone-project')).toBeHidden()
  })

  test('Istoric, Marcaje and Programe are tabs with their whole names, and a verse picked there opens in the Bible tab', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await openGenesisOne(page)
    await verses(page).getByText('La început, Dumnezeu').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')

    // Every tab shows its whole name, "Prezentări" included, on a narrow phone too.
    for (const width of [PHONE.width, 360]) {
      await page.setViewportSize({ ...PHONE, width })
      for (const tab of await page.getByRole('tab').all()) {
        const clipped = await tab.evaluate(
          (el) => el.scrollWidth > el.clientWidth,
        )
        expect(clipped, `${await tab.innerText()} at ${width}px`).toBe(false)
      }
    }
    await page.setViewportSize(PHONE)

    for (const id of ['bookmarks', 'programs', 'history']) {
      await page.getByTestId(`workspace-tab-${id}`).click()
      await expect(page.getByTestId(`workspace-panel-${id}`)).toBeVisible()
      await expect(page.getByTestId('workspace-panel-navigation')).toBeHidden()
    }

    await page
      .getByTestId('workspace-panel-history')
      .getByText('Geneza 1:1')
      .first()
      .click()
    await expect(page.getByTestId('workspace-tab-navigation')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(
      verses(page).getByText('La început, Dumnezeu'),
    ).toBeInViewport()
  })

  test.describe('on a touch screen', () => {
    test.use({ viewport: PHONE, hasTouch: true, isMobile: true })

    test('keyboard hints are left out, and the search hint fits its box', async ({
      page,
    }) => {
      await openGenesisOne(page)
      await expect(page.locator('kbd').filter({ visible: true })).toHaveCount(0)
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 844 })
        const search = page.getByPlaceholder(/Gen 1:1/).first()
        await expect(search).toBeVisible()
        await expect(search).toHaveAttribute(
          'placeholder',
          'Caută „Gen 1:1” sau cuvinte',
        )
        // The placeholder's text, as the box draws it, against its room.
        const overflow = await search.evaluate((input: HTMLInputElement) => {
          const style = getComputedStyle(input)
          const context = document.createElement('canvas').getContext('2d')
          if (!context) return Number.POSITIVE_INFINITY
          context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
          // An input's clientWidth is its text box already, padding left out.
          const room = input.clientWidth
          return context.measureText(input.placeholder).width - room
        })
        expect(overflow).toBeLessThanOrEqual(0)
      }
    })
  })

  test('a desktop keeps its columns, with no phone bar', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto('/bible')
    await expect(page.getByTestId('workspace-panel-history')).toBeVisible()
    await expect(page.getByTestId('workspace-panel-navigation')).toBeVisible()
    await expect(page.getByTestId('bible-phone-controls')).toHaveCount(0)
    await expect(page.getByTestId('workspace-tab-history')).toHaveCount(0)
  })
})
