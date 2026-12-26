import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'
import { stopMusic } from './helpers/stop-music'
import { watchForShifts } from './helpers/watch-for-shifts'

/**
 * Opening or closing Mixing's views moves and covers nothing else (CH-369):
 * not a row of the sidebar, its footer or the page, with the sidebar open or
 * collapsed to icons, in a tall or a short window, on a phone, and wherever
 * Mixing sits in the list. Every view can still be reached.
 */

// Playwright hides scrollbars; here one that appears must narrow no row.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const toggleOf = (page: Page) => page.getByTestId('sidebar-submenu-toggle')
const viewsOf = (page: Page) => page.locator('[data-submenu-row]')

async function expectOpen(page: Page, open: boolean) {
  await expect(toggleOf(page)).toHaveAttribute('aria-expanded', String(open))
  await expect(viewsOf(page).first()).toBeVisible({ visible: open })
}

/** The rows, groups and footer parts the open views lie over. */
const coveredByViews = (page: Page) =>
  page.evaluate(() => {
    const menu = document.querySelector('[data-sidebar-submenu]')!
    const list = document.querySelector('[data-testid="sidebar-pages"]')!
    const at = menu.getBoundingClientRect()
    return [...list.querySelectorAll('section, section a, section button')]
      .filter((el) => {
        const { top, bottom } = el.getBoundingClientRect()
        return top < at.bottom && bottom > at.top
      })
      .map((el) => el.getAttribute('data-testid') ?? el.tagName)
  })

/** Opens and closes the views, by mouse and keyboard, and gives what moved. */
async function shiftsWhileToggling(page: Page) {
  await toggleOf(page).scrollIntoViewIfNeeded()
  const stop = await watchForShifts(page)
  for (const press of [
    () => toggleOf(page).click(),
    () => toggleOf(page).press('Enter'),
  ]) {
    await press()
    await expectOpen(page, true)
    expect(await coveredByViews(page)).toEqual([])
    await press()
    await expectOpen(page, false)
  }
  return stop()
}

test.describe('Sidebar: opening a submenu moves nothing', () => {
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
        expect(await coveredByViews(page)).toEqual([])
      })
    }
  }

  test('closed while the list is scrolled down to them, in a short window', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 640 })
    await page.goto('/songs')
    await toggleOf(page).click()
    await expectOpen(page, true)
    const list = page.getByTestId('sidebar-pages')
    // Mixing's row is at the top of what shows, its views under it.
    await toggleOf(page).evaluate((el) => el.scrollIntoView({ block: 'start' }))
    const scrolled = await list.evaluate((el) => el.scrollTop)
    expect(scrolled).toBeGreaterThan(100)
    const stop = await watchForShifts(page)
    await toggleOf(page).click()
    await expectOpen(page, false)
    await toggleOf(page).click()
    await expectOpen(page, true)
    await toggleOf(page).click()
    await expectOpen(page, false)
    expect(await stop()).toEqual([])

    // The room they left goes as the list is scrolled back up.
    await list.hover()
    await page.mouse.wheel(0, -2000)
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0)
    await expect
      .poll(() =>
        list.evaluate((el) => {
          const last = [...el.querySelectorAll('section')].at(-1)!
          const end = last.getBoundingClientRect().bottom
          return Math.round(
            el.scrollHeight -
              Math.max(
                el.clientHeight,
                end - el.getBoundingClientRect().top + 8,
              ),
          )
        }),
      )
      .toBeLessThanOrEqual(1)
  })

  test('with Mixing moved up the list, its views are a group at the end', async ({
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
      await expect(
        page.getByRole('heading', { name: 'Mixing views' }),
      ).toBeVisible()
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
      const stop = await watchForShifts(page)
      await toggleOf(page).tap()
      await expectOpen(page, true)
      expect(await coveredByViews(page)).toEqual([])
      await toggleOf(page).tap()
      await expectOpen(page, false)
      expect(await stop()).toEqual([])
    })
  })
})
