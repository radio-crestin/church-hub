import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'
import { stopMusic } from './helpers/stop-music'
import { watchForShifts } from './helpers/watch-for-shifts'

/**
 * Mixing's views open right below its row, and the rows after them move down
 * to make room (CH-422). Nothing else moves, and nothing is covered (CH-369):
 * not a row above, the footer or the page, with the sidebar open or collapsed
 * to icons, in a tall or a short window, on a phone, and wherever Mixing sits
 * in the list. Closing them puts every row back.
 */

// Playwright hides scrollbars; here one that appears must narrow no row.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const toggleOf = (page: Page) => page.getByTestId('sidebar-submenu-toggle')
const viewsOf = (page: Page) => page.locator('[data-submenu-row]')

async function expectOpen(page: Page, open: boolean) {
  await expect(toggleOf(page)).toHaveAttribute('aria-expanded', String(open))
  await expect(viewsOf(page).first()).toBeVisible({ visible: open })
}

/** The list's rows, from top to bottom as they are drawn; "covered" where two overlap. */
const rowsDrawn = (page: Page) =>
  page.getByTestId('sidebar-pages').evaluate((list) => {
    const rows = [...list.querySelectorAll('a')]
      .map((el) => ({ el, at: el.getBoundingClientRect() }))
      .filter(({ at }) => at.height > 0)
      .sort((a, b) => a.at.top - b.at.top)
    return rows.flatMap(({ el, at }, i) => {
      const name = el.dataset.testid!.replace(/^sidebar-(link-)?/, '')
      const above = rows[i - 1]?.at.bottom ?? Number.NEGATIVE_INFINITY
      return at.top < above - 0.5 ? ['covered', name] : [name]
    })
  })

const VIEW_ROWS = [
  'mixer',
  'service',
  'console',
  'recordings',
  'rooms',
  'stream',
  'settings',
  'agents',
].map((view) => `mixing-view-${view}`)

/** The open views are Mixing's next rows, then come the rows that followed it. */
async function expectRightBelowMixing(page: Page, closed: string[]) {
  const at = closed.indexOf('mixing') + 1
  await expect
    .poll(() => rowsDrawn(page))
    .toEqual([...closed.slice(0, at), ...VIEW_ROWS, ...closed.slice(at)])
}

/** Opens and closes the views, by mouse and keyboard, and gives what moved. */
async function shiftsWhileToggling(page: Page) {
  await toggleOf(page).scrollIntoViewIfNeeded()
  const closed = await rowsDrawn(page)
  expect(closed).not.toContain('covered')
  const stop = await watchForShifts(page, 'sidebar-link-mixing')
  for (const press of [
    () => toggleOf(page).click(),
    () => toggleOf(page).press('Enter'),
  ]) {
    await press()
    await expectOpen(page, true)
    await expectRightBelowMixing(page, closed)
    await expect(toggleOf(page)).toBeInViewport({ ratio: 1 })
    await press()
    await expectOpen(page, false)
  }
  return stop()
}

test.describe('Sidebar: a submenu opens right below its page', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
    // Rows that come and go by themselves are not the submenu's doing: the
    // music another spec left loaded, an online service that doesn't answer.
    await stopMusic(page)
    await page.route('**/api/backend/status', (route) =>
      route.fulfill({ json: { data: null } }),
    )
  })

  for (const collapsed of [false, true]) {
    for (const height of [1080, 720, 480]) {
      const sidebarIs = collapsed ? 'collapsed to icons' : 'open'
      test(`with the sidebar ${sidebarIs}, in a window ${height}px tall`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 1280, height })
        await page.goto('/songs')
        const sidebar = page.getByTestId('main-sidebar')
        if (collapsed) {
          await page.getByTestId('sidebar-collapse-toggle').click()
          await expect
            .poll(async () => (await sidebar.boundingBox())!.width)
            .toBe(80)
        }
        expect(await shiftsWhileToggling(page)).toEqual([])

        // Every view is reached, the list scrolled as a wheel does.
        await toggleOf(page).click()
        await viewsOf(page).last().click()
        await expect(page).toHaveURL(/view=agents/)
        await expect(viewsOf(page).last()).toBeInViewport({ ratio: 1 })
        expect(await rowsDrawn(page)).not.toContain('covered')
      })
    }
  }

  test('shows the views and Settings, as far as they fit, in a short window, and leaves no empty room', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 640 })
    await page.goto('/songs')
    const list = page.getByTestId('sidebar-pages')
    await expect(toggleOf(page)).toBeVisible()
    const heightWas = await list.evaluate((el) => el.scrollHeight)
    await toggleOf(page).click()
    await expectOpen(page, true)
    // Only once it has unfolded: before that Settings still shows anyway.
    await page
      .locator('[data-sidebar-submenu]')
      .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    await expect
      .poll(() =>
        list.evaluate((el) => {
          const { top, bottom } = el.getBoundingClientRect()
          const edge = (of: string, side: 'top' | 'bottom') =>
            el.querySelector(of)!.getBoundingClientRect()[side]
          const toSettings =
            edge('[data-testid="sidebar-link-settings"]', 'bottom') - bottom
          const toMixing =
            edge('[data-testid="sidebar-link-mixing"]', 'top') - top
          return Math.min(toSettings, toMixing)
        }),
      )
      .toBeLessThanOrEqual(1)
    await expect(toggleOf(page)).toBeInViewport({ ratio: 1 })
    await toggleOf(page).click()
    await expectOpen(page, false)
    await expect(toggleOf(page)).toBeInViewport({ ratio: 1 })
    expect(await list.evaluate((el) => el.scrollHeight)).toBe(heightWas)
  })

  test('already open as the page loads, scrolls nothing by itself', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 640 })
    await page.goto('/songs')
    await toggleOf(page).click()
    await expectOpen(page, true)
    await page.reload()
    await expectOpen(page, true)
    await expect(page.getByTestId('sidebar-pages')).toHaveJSProperty(
      'scrollTop',
      0,
    )
  })

  test('with Mixing moved up the list, its views open there too', async ({
    page,
    request,
  }) => {
    const original = await readSidebar(request)
    const ids = ['mixing', 'songs', 'bible', 'schedules', 'livestream']
    try {
      await writeSidebar(
        request,
        JSON.stringify({
          version: 2,
          items: ids.map((id, order) => ({
            id,
            type: 'builtin',
            builtinId: id,
            isVisible: true,
            order,
            group: 'library',
            settings: { shortcuts: [], focusSearchOnNavigate: false },
          })),
        }),
      )
      await page.setViewportSize({ width: 1280, height: 1080 })
      await page.goto('/songs')
      await expect(toggleOf(page)).toBeVisible()
      expect(await shiftsWhileToggling(page)).toEqual([])
      await toggleOf(page).click()
      await viewsOf(page).nth(1).click()
      await expect(page).toHaveURL(/view=service/)
    } finally {
      await writeSidebar(request, original)
    }
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('in the menu', async ({ page }) => {
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      const sidebar = page.getByTestId('main-sidebar')
      await expect.poll(async () => (await sidebar.boundingBox())!.x).toBe(0)
      await toggleOf(page).scrollIntoViewIfNeeded()
      const closed = await rowsDrawn(page)
      const stop = await watchForShifts(page, 'sidebar-link-mixing')
      await toggleOf(page).tap()
      await expectOpen(page, true)
      await expectRightBelowMixing(page, closed)
      await toggleOf(page).tap()
      await expectOpen(page, false)
      expect(await stop()).toEqual([])
    })
  })
})
