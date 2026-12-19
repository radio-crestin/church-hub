import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * A song on a phone shows its slides alone: the header at the top, the slides
 * with the live one marked, and the tab bar under them, always. No big
 * preview: while anything is live, a low bar docked above the tab bar holds a
 * small picture of it, its kind's icon and hide / previous / next as icons, on the song, the
 * songs list and the Bible, whichever tab is open. The header is one line
 * (menu, Back, title, actions), and the versions open from its ⋯ menu in a
 * sheet. A computer keeps its preview. The phone's menu opens from the button at the left of every top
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
      // One line: the menu, Back, the title, then the actions as 40px icons
      // (44px to a tap), Edit a filled square with its word spoken.
      const titleBox = await page.getByTestId('page-title').boundingBox()
      const titleMiddle = (titleBox?.y ?? 0) + (titleBox?.height ?? 0) / 2
      for (const id of [
        'phone-menu-button',
        'song-back',
        'song-bookmark-toggle',
        'song-actions-menu',
        'song-edit',
      ]) {
        const box = await page.getByTestId(id).boundingBox()
        expect(box?.height ?? 0, id).toBeGreaterThanOrEqual(40)
        expect(box?.width ?? 0, id).toBeGreaterThanOrEqual(32)
        expect((box?.x ?? 0) + (box?.width ?? 0), id).toBeLessThanOrEqual(
          phone.width,
        )
        const middle = (box?.y ?? 0) + (box?.height ?? 0) / 2
        expect(Math.abs(middle - titleMiddle), id).toBeLessThanOrEqual(12)
      }
      const edit = await page.getByTestId('song-edit').boundingBox()
      expect(edit?.width ?? 0).toBeLessThanOrEqual(44)
      await expect(page.getByTestId('song-edit')).toHaveAccessibleName(
        /Editează|Edit/,
      )
      // Adding to a presentation and setting the key open from the ⋯ menu.
      await expect(page.getByTestId('song-add-to-schedule')).toHaveCount(0)
      await page.getByTestId('song-actions-menu').click()
      await expect(page.getByTestId('song-add-to-schedule')).toBeVisible()
      await expect(page.getByTestId('song-set-key-line')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('song-add-to-schedule')).toHaveCount(0)
      // Nothing else: no preview, no tabs of side panels, no versions tab.
      await expect(
        page.locator('[data-testid^="song-phone-tab-"]'),
      ).toHaveCount(0)
      await expect(page.getByTestId('live-preview')).toHaveCount(0)
      await expect(page.getByTestId('song-phone-stage')).toHaveCount(0)
      await expect(page.getByTestId('workspace-pinned')).toHaveCount(0)
      // The collapsed preview sits in the bar: the way to the control room
      // (a small picture of what is live) taking the free room, its kind's
      // icon (the title spoken and a tooltip), then Stop, previous and next
      // as icons with spoken names only.
      await expect(page.getByTestId('song-phone-live-thumbnail')).toBeVisible()
      const content = page.getByTestId('song-phone-content')
      await expect(content).toHaveAccessibleName(/E2E Song on a phone/)
      await expect(content).toHaveAttribute('title', /E2E Song on a phone/)
      const order = ['content', 'hide', 'prev', 'next']
      const boxes = []
      for (const name of order) {
        const id = `song-phone-${name}`
        expect(await visibleText(page, id)).toBe('')
        const box = await page.getByTestId(id).boundingBox()
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
          phone.width,
        )
        boxes.push(box)
      }
      const [, hide, prev, next] = boxes
      // In that order, previous and next side by side.
      for (let i = 1; i < boxes.length; i++) {
        expect(boxes[i]?.x ?? 0).toBeGreaterThan(boxes[i - 1]?.x ?? 0)
      }
      expect(
        (next?.x ?? 0) - ((prev?.x ?? 0) + (prev?.width ?? 0)),
      ).toBeLessThanOrEqual(8)
      // One height for the row; previous and next the widest buttons, the
      // screen taking the row's free room (CH-318).
      expect(prev?.height ?? 0).toBe(hide?.height ?? 0)
      expect(next?.height ?? 0).toBe(prev?.height ?? 0)
      expect(next?.height ?? 0).toBeGreaterThanOrEqual(56)
      expect(prev?.width ?? 0).toBeGreaterThan(hide?.width ?? 0)
      expect(
        Math.abs((next?.width ?? 0) - (prev?.width ?? 0)),
      ).toBeLessThanOrEqual(8)
      const room = await page
        .getByTestId('song-phone-live-thumbnail')
        .boundingBox()
      expect(room?.width ?? 0).toBeGreaterThan(next?.width ?? 0)
      expect(room?.height ?? 0).toBe(next?.height ?? 0)
      // The song's icon sits on the controls' filled background.
      const fill = (id: string) =>
        page
          .getByTestId(id)
          .evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(await fill('song-phone-content')).toBe(
        await fill('song-phone-prev'),
      )
      await expect(page.getByTestId('song-phone-hide')).toHaveAccessibleName(
        /Ascunde|Hide/,
      )
      await expect(page.getByTestId('song-phone-prev')).toHaveAccessibleName(
        /Anterior|Previous/,
      )
      await expect(page.getByTestId('song-phone-next')).toHaveAccessibleName(
        /Următor|Next/,
      )
      // One low row.
      const bar = await page.getByTestId('song-phone-controls').boundingBox()
      expect(bar?.height ?? 0).toBeLessThanOrEqual(66)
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
      // Nothing live: the bar stays, its screen empty.
      await expect(
        page.getByTestId('song-phone-live-thumbnail'),
      ).toHaveAttribute('data-live', 'false')
    })
  }

  for (const phone of PHONES) {
    test(`the versions open from the ⋯ menu in a sheet, its title whole and its buttons 44px (${phone.width} wide)`, async ({
      page,
    }) => {
      await setAppLanguage(page, 'ro')
      await page.setViewportSize({ width: phone.width, height: phone.height })
      await page.goto(`/songs/${songId}`)
      await expect(page.getByTestId('song-slide-0')).toBeVisible({
        timeout: 15000,
      })
      const sheet = page.getByTestId('song-versions-sheet')
      await expect(sheet).toBeHidden()

      await page.getByTestId('song-actions-menu').click()
      await page.getByTestId('song-versions').click()
      await expect(sheet).toBeVisible()
      // It sits at the bottom of the screen, over the page.
      const box = await sheet.boundingBox()
      expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(phone.height)

      // The whole title, never "Versiuni al…" (CH-232).
      const title = sheet.getByTestId('versions-title')
      await expect(title).toHaveText(/^Versiuni ale cântării/)
      expect(
        await title.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true)
      // Its buttons are 44px and drawn that size: Add a version and Same
      // theme on a filled background, all inside the screen.
      for (const id of [
        'versions-add',
        'versions-same-theme',
        'versions-close',
      ]) {
        const button = sheet.getByTestId(id)
        const rect = await button.boundingBox()
        expect(rect?.height ?? 0, id).toBeGreaterThanOrEqual(44)
        expect(rect?.width ?? 0, id).toBeGreaterThanOrEqual(44)
        expect((rect?.x ?? 0) + (rect?.width ?? 0), id).toBeLessThanOrEqual(
          phone.width,
        )
      }
      for (const id of ['versions-add', 'versions-same-theme']) {
        const fill = await sheet
          .getByTestId(id)
          .evaluate((el) => getComputedStyle(el).backgroundColor)
        expect(fill, id).not.toBe('rgba(0, 0, 0, 0)')
      }
      await expect(sheet.getByTestId('versions-add')).toHaveText(
        'Adaugă o versiune',
      )

      await sheet.getByTestId('versions-close').click()
      await expect(sheet).toBeHidden()
      await expect(page.getByTestId('song-slide-0')).toBeVisible()
    })
  }
})
