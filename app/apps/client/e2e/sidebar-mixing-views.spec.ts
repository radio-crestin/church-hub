import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Mixing's views in the sidebar (CH-369): a list the user opens and closes by
 * hand, from the arrow on Mixing's row, with the mouse, the keyboard or touch.
 * It stays as they left it, on every page and after a restart; hovering or
 * pressing Mixing itself never opens it. Collapsed to icons, the sidebar shows
 * the views as icons. Where they open and what moves: sidebar-submenu-no-shift.
 */

const VIEWS = [
  'mixer',
  'console',
  'recordings',
  'rooms',
  'stream',
  'settings',
  'agents',
] as const

const toggleOf = (page: Page) =>
  page.getByTestId('main-sidebar').getByRole('button', { name: 'Mixing views' })

const rowOf = (page: Page, view: string) =>
  page.getByTestId(`sidebar-mixing-view-${view}`)

async function expectOpen(page: Page, open: boolean) {
  await expect(toggleOf(page)).toHaveAttribute('aria-expanded', String(open))
  await expect(rowOf(page, 'mixer')).toBeVisible({ visible: open })
}

test.describe('Sidebar: Mixing views', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await page.setViewportSize({ width: 1280, height: 1080 })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('goes to each view, in their order, and marks the current one', async ({
    page,
  }) => {
    await page.goto('/mixing')
    await toggleOf(page).click()
    await expectOpen(page, true)
    // One way to switch on a wide window: the control bar has no views of its own.
    await expect(page.getByTestId('mixing-view-mixer')).toHaveCount(0)
    await expect(
      page.getByTestId('main-sidebar').locator('[data-submenu-row]'),
    ).toHaveText([
      'Mixer',
      'Routing & FX',
      'Recordings',
      'Rooms',
      'Stream',
      'Settings',
      'Agents',
    ])

    for (const view of VIEWS) {
      await rowOf(page, view).click()
      if (view === 'mixer') await expect(page).not.toHaveURL(/view=/)
      else await expect(page).toHaveURL(new RegExp(`view=${view}`))
      await expect(page.getByTestId(`mixing-view-panel-${view}`)).toBeVisible()
      await expect(rowOf(page, view)).toHaveAttribute('aria-current', 'page')
      await expect(
        page.locator('[data-submenu-row][aria-current="page"]'),
      ).toHaveCount(1)
    }
    // A section open in Settings still marks Settings.
    await rowOf(page, 'settings').click()
    await page.getByTestId('mixing-setup-section-console-setup').click()
    await expect(page).toHaveURL(/section=console-setup/)
    await expect(rowOf(page, 'settings')).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  for (const collapsed of [false, true]) {
    const sidebarIs = collapsed ? 'collapsed to icons' : 'open'

    test(`with the sidebar ${sidebarIs}, only the arrow opens the views: not a mouse over Mixing, nor a press on it`, async ({
      page,
    }) => {
      await page.goto('/songs')
      if (collapsed) await page.getByTestId('sidebar-collapse-toggle').click()
      const mixing = page.getByTestId('sidebar-link-mixing')
      await expectOpen(page, false)
      // Every time the views show is counted, however short.
      await page.evaluate(() => {
        const seen = window as unknown as { shown: number }
        seen.shown = 0
        new MutationObserver(() => {
          seen.shown += 1
        }).observe(document.querySelector('[data-sidebar-submenu]')!, {
          attributes: true,
        })
      })
      const row = (await mixing.boundingBox())!
      const x = row.x + row.width / 2
      // Quickly across, slowly across, then resting on the row and its arrow.
      await page.mouse.move(x, row.y - 60)
      await page.mouse.move(x, row.y + 90, { steps: 3 })
      await page.mouse.move(x, row.y - 60, { steps: 60 })
      // Nothing may open, however long it rests: longer than a hover takes to act.
      await mixing.hover()
      await page.waitForTimeout(700)
      await toggleOf(page).hover()
      await page.waitForTimeout(700)
      await expectOpen(page, false)

      await mixing.click()
      await expect(page).toHaveURL(/\/mixing$/)
      await expect(page.getByTestId('mixing-view-panel-mixer')).toBeVisible()
      await expectOpen(page, false)
      expect(
        await page.evaluate(
          () => (window as unknown as { shown: number }).shown,
        ),
      ).toBe(0)

      await toggleOf(page).click()
      await expectOpen(page, true)
      // Nor does a press on Mixing, or leaving it, close them.
      await rowOf(page, 'stream').click()
      await expect(page).toHaveURL(/view=stream/)
      await mixing.click()
      await expect(page).toHaveURL(/\/mixing$/)
      await page.mouse.move(900, 300)
      await expectOpen(page, true)
      await toggleOf(page).click()
      await expectOpen(page, false)
    })

    test(`with the sidebar ${sidebarIs}, the views stay as they were left, on every page and after a restart`, async ({
      page,
      context,
    }) => {
      await page.goto('/mixing')
      if (collapsed) await page.getByTestId('sidebar-collapse-toggle').click()
      for (const open of [true, false]) {
        await toggleOf(page).click()
        await expectOpen(page, open)
        await page.getByTestId('sidebar-link-songs').click()
        await expect(page).toHaveURL(/\/songs/)
        await expectOpen(page, open)
        await page.reload()
        await expectOpen(page, open)
        // The app started again: a new window with the same storage.
        const again = await context.newPage()
        await setAppLanguage(again, 'en')
        await again.goto('/bible')
        await expectOpen(again, open)
        await again.close()
      }
    })

    test(`with the sidebar ${sidebarIs}, the keyboard opens, walks and closes the views`, async ({
      page,
    }) => {
      await page.goto('/mixing')
      if (collapsed) await page.getByTestId('sidebar-collapse-toggle').click()
      const toggle = toggleOf(page)
      await toggle.focus()
      await page.keyboard.press('Enter')
      await expectOpen(page, true)
      await page.keyboard.press('Enter')
      await expectOpen(page, false)
      await page.keyboard.press('ArrowRight')
      await expectOpen(page, true)
      await page.keyboard.press('ArrowRight')
      await expect(rowOf(page, 'mixer')).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(rowOf(page, 'console')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/view=console/)
      await page.keyboard.press('End')
      await expect(rowOf(page, 'agents')).toBeFocused()
      await page.keyboard.press('ArrowLeft')
      await expect(toggle).toBeFocused()
      await page.keyboard.press('ArrowLeft')
      await expectOpen(page, false)
      // Closed, they are out of the tab order.
      await page.keyboard.press('Tab')
      await expect(page.locator('[data-submenu-row]:focus')).toHaveCount(0)
    })
  }

  test('collapsed to icons, each view is an icon with its name', async ({
    page,
  }) => {
    await page.goto('/mixing')
    await page.getByTestId('sidebar-collapse-toggle').click()
    await toggleOf(page).click()
    const side = page.getByTestId('main-sidebar')
    await expect.poll(async () => (await side.boundingBox())!.width).toBe(80)
    for (const view of VIEWS) {
      await expect(rowOf(page, view).locator('svg')).toBeVisible()
    }
    const routing = page.getByRole('link', {
      name: 'Routing & FX',
      exact: true,
    })
    await expect(routing).toHaveAttribute('data-tooltip', 'Routing & FX')
    await routing.click()
    await expect(page).toHaveURL(/view=console/)
    await expect(routing).toHaveAttribute('aria-current', 'page')
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`its texts read clearly in ${theme}`, async ({ page }) => {
      await page.route('**/api/settings/app_settings/theme', (route) =>
        route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
      )
      await page.goto('/mixing?view=mixer')
      await toggleOf(page).click()
      await expect(rowOf(page, 'mixer')).toHaveAttribute('aria-current', 'page')
      const colours = await page.evaluate(() => {
        const css = (el: Element | null, key: 'color' | 'backgroundColor') =>
          el ? getComputedStyle(el)[key] : ''
        /** The colour behind an element: its first ancestor with a fill. */
        const fillBehind = (el: Element | null): string => {
          for (let at = el; at; at = at.parentElement) {
            const fill = getComputedStyle(at).backgroundColor
            if (fill !== 'rgba(0, 0, 0, 0)' && fill !== 'transparent') {
              return fill
            }
          }
          return ''
        }
        const sidebar = document.querySelector('[data-testid="main-sidebar"]')
        const row = (view: string) =>
          document.querySelector(`[data-testid="sidebar-mixing-view-${view}"]`)
        return {
          panel: fillBehind(sidebar),
          view: css(row('console'), 'color'),
          current: css(row('mixer'), 'color'),
          currentFill: css(row('mixer'), 'backgroundColor'),
        }
      })
      expect(contrastRatio(colours.view, colours.panel)).toBeGreaterThanOrEqual(
        4.5,
      )
      expect(
        contrastRatio(colours.current, colours.currentFill),
      ).toBeGreaterThanOrEqual(4.5)
    })
  }

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test.beforeEach(({ page }) =>
      page.setViewportSize({ width: 390, height: 844 }),
    )

    test('in the menu, the arrow opens the views without leaving the page, and a view goes there and closes the menu', async ({
      page,
    }) => {
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      await expectOpen(page, false)
      await toggleOf(page).tap()
      await expectOpen(page, true)
      await expect(page).toHaveURL(/\/songs/)
      const row = rowOf(page, 'recordings')
      expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await row.tap()
      await expect(page).toHaveURL(/view=recordings/)
      await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
        'data-open',
        'false',
      )
      // The page keeps its own row of them.
      await expect(page.getByTestId('mixing-view-recordings')).toHaveAttribute(
        'aria-selected',
        'true',
      )
      // Another page closes it too when nothing in it was tapped.
      const menu = page.getByTestId('main-sidebar')
      await page.getByTestId('phone-menu-button').tap()
      await expect(menu).toHaveAttribute('data-open', 'true')
      await page.goBack()
      await expect(page).toHaveURL(/\/songs/)
      await expect(menu).toHaveAttribute('data-open', 'false')
      await page.goForward()
      await expect(page).toHaveURL(/view=recordings/)
      await page.getByTestId('phone-menu-button').tap()
      await toggleOf(page).tap()
      await expectOpen(page, false)
      await page.getByTestId('sidebar-link-mixing').tap()
      await expect(page).toHaveURL(/\/mixing$/)
    })
  })
})
