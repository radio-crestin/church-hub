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

  test('no preview: the bottom bar shows the screen, with the controls, while a verse is live', async ({
    page,
    request,
  }) => {
    await onPhone(page)
    await openGenesisOne(page)
    // Nothing live: no bar (CH-393), no preview.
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
    await expect(thumbnail).toHaveAccessibleName('Deschide pagina Proiecție')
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
    // Hidden, the bar goes (CH-393), and stays away when the page is opened
    // again; a tap on the verse shows it again.
    await expect(bar).toHaveCount(0)
    await page.getByTestId('mobile-tab-songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await page.getByTestId('mobile-tab-bible').click()
    await expect(page).toHaveURL(/\/bible/)
    await expect(page.locator('[data-verse="1"].bg-selected')).toBeVisible()
    await expect(verses(page).getByText('La început, Dumnezeu')).toBeVisible()
    await expect(bar).toHaveCount(0)
    await verses(page).getByText('La început, Dumnezeu').click()
    await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')

    // The picture opens the control room.
    await page.getByTestId('bible-phone-live-thumbnail').click()
    await expect(page).toHaveURL(/\/present/)
  })

  for (const width of [390, 360]) {
    test(`at ${width} px, a live verse's previous and next keep the bar's height, next much the widest`, async ({
      page,
      request,
    }) => {
      await onPhone(page)
      await page.setViewportSize({ width, height: 800 })
      await openGenesisOne(page)
      await verses(page).getByText('La început, Dumnezeu').click()
      await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')
      // The page hears it went live after the server says so: measured
      // before, the thumbnail still has the content button's room.
      await expect(page.getByTestId('bible-phone-live-thumbnail')).toBeVisible()
      await expect(page.getByTestId('bible-phone-content')).toBeVisible()

      // Every target fits the screen, in order, none under 44 px.
      const boxes: Record<
        string,
        { x: number; width: number; height: number }
      > = {}
      let right = 0
      for (const id of ['live-thumbnail', 'content', 'hide', 'prev', 'next']) {
        const box = await page.getByTestId(`bible-phone-${id}`).boundingBox()
        expect(box?.height ?? 0, id).toBeGreaterThanOrEqual(44)
        expect(box?.width ?? 0, id).toBeGreaterThanOrEqual(44)
        expect(box?.x ?? 0, id).toBeGreaterThanOrEqual(right)
        right = (box?.x ?? 0) + (box?.width ?? 0)
        boxes[id] = box ?? { x: 0, width: 0, height: 0 }
      }
      expect(right).toBeLessThanOrEqual(width)
      const { hide, prev, next } = boxes
      expect(next.height).toBe(prev.height)
      expect(prev.width).toBeGreaterThan(hide.width)
      // The way to the control room takes the free room, next stays compact.
      expect(boxes['live-thumbnail'].width).toBeGreaterThan(next.width)
      expect(boxes['live-thumbnail'].height).toBe(next.height)
      expect(Math.abs(next.width - prev.width)).toBeLessThanOrEqual(8)
      // Next ends the row, at its padding.
      expect(right).toBeGreaterThanOrEqual(width - 16)
      const bar = await page.getByTestId('bible-phone-controls').boundingBox()
      expect(bar?.height ?? 0).toBeLessThanOrEqual(66)
      // The verse's icon sits on the controls' filled background.
      const fill = (id: string) =>
        page
          .getByTestId(id)
          .evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(await fill('bible-phone-content')).toBe(
        await fill('bible-phone-prev'),
      )
    })

    test(`at ${width} px, a waiting verse's Show fits the bar beside what is live`, async ({
      page,
      request,
    }) => {
      await onPhone(page)
      await page.setViewportSize({ width, height: 800 })
      await openGenesisOne(page)
      await verses(page).getByText('La început, Dumnezeu').click()
      await expect.poll(() => presentedReference(request)).toBe('Geneza 1:1')

      // Verse 3 picked from a search waits, while 1:1 stays live.
      const url = new URL(page.url())
      url.searchParams.set('verse', '3')
      url.searchParams.set('select', 'true')
      await page.goto(url.toString())
      const show = page.getByTestId('bible-phone-project')
      await expect(show).toBeVisible({ timeout: 15000 })
      await expect(show).toHaveAccessibleName(/Afișează/)
      await expect(page.getByTestId('bible-phone-live-thumbnail')).toBeVisible()

      // Every target fits the screen, in order, none under 44 px.
      let right = 0
      for (const id of [
        'live-thumbnail',
        'content',
        'project',
        'prev',
        'next',
      ]) {
        const box = await page.getByTestId(`bible-phone-${id}`).boundingBox()
        expect(box?.height ?? 0, id).toBeGreaterThanOrEqual(44)
        expect(box?.width ?? 0, id).toBeGreaterThanOrEqual(44)
        expect(box?.x ?? 0, id).toBeGreaterThanOrEqual(right)
        right = (box?.x ?? 0) + (box?.width ?? 0)
      }
      expect(right).toBeLessThanOrEqual(width)
      // Its word shows only where it fits whole, inside the padding; it
      // shows at 390 px, and gives way to the icon alone at 360 px.
      const word = show.locator('span')
      const wordBox = await word.boundingBox()
      const showBox = await show.boundingBox()
      if (width >= 390) expect(wordBox?.width ?? 0).toBeGreaterThan(20)
      if ((wordBox?.width ?? 0) > 1) {
        expect((wordBox?.x ?? 0) + (wordBox?.width ?? 0)).toBeLessThanOrEqual(
          (showBox?.x ?? 0) + (showBox?.width ?? 0) - 12,
        )
      }
      // Previous and next keep the bar's height, side by side the same.
      const prev = await page.getByTestId('bible-phone-prev').boundingBox()
      const next = await page.getByTestId('bible-phone-next').boundingBox()
      expect(next?.height ?? 0).toBe(prev?.height ?? 0)
      expect(next?.width ?? 0).toBe(prev?.width ?? 0)

      await show.click()
      await expect.poll(() => presentedReference(request)).toBe('Geneza 1:3')
    })
  }

  test.describe('on a touch screen', () => {
    test.use({ viewport: PHONE, hasTouch: true, isMobile: true })
  })
})
