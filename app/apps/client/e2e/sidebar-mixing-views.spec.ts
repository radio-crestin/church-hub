import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Mixing's views in the sidebar: a submenu under Mixing, grouped by the mixer
 * each view works on, the current view selected, open or closed remembered,
 * the arrow keys, a flyout when the sidebar is collapsed, the same tree in
 * the phone's menu, and a calm expand that reduced motion turns off.
 */

const VIEWS = [
  'service',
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

async function submenuTransition(page: Page) {
  const id = await toggleOf(page).getAttribute('aria-controls')
  return page.evaluate((submenuId) => {
    const style = getComputedStyle(document.getElementById(submenuId ?? '')!)
    return {
      property: style.transitionProperty,
      duration: style.transitionDuration,
    }
  }, id)
}

test.describe('Sidebar: Mixing views', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('goes to each view, marks the current one, and stays open or closed after a reload', async ({
    page,
  }) => {
    await page.goto('/mixing')
    const toggle = toggleOf(page)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // One way to switch on a wide window: the control bar has no views of its own.
    await expect(page.getByTestId('mixing-view-service')).toHaveCount(0)

    // Grouped by the mixer each view works on.
    const consoleViews = page.getByRole('group', { name: 'Console' })
    await expect(consoleViews.locator('[data-submenu-row]')).toHaveText([
      'Service',
      'Mixer',
      'Routing & FX',
      'Recordings',
      'Rooms',
    ])
    await expect(
      page
        .getByRole('group', { name: 'Virtual mixer' })
        .locator('[data-submenu-row]'),
    ).toHaveText(['Stream'])

    for (const view of VIEWS) {
      await rowOf(page, view).click()
      if (view === 'service') await expect(page).not.toHaveURL(/view=/)
      else await expect(page).toHaveURL(new RegExp(`view=${view}`))
      await expect(page.getByTestId(`mixing-view-panel-${view}`)).toBeVisible()
      await expect(rowOf(page, view)).toHaveAttribute('aria-current', 'page')
      await expect(
        page.locator('[data-submenu-row][aria-current="page"]'),
      ).toHaveCount(1)
    }
    // A section open in Settings still marks Settings.
    await rowOf(page, 'settings').click()
    await page.getByTestId('mixing-setup-section-safety').click()
    await expect(page).toHaveURL(/section=safety/)
    await expect(rowOf(page, 'settings')).toHaveAttribute(
      'aria-current',
      'page',
    )

    // Closed, its views are out of sight and out of the tab order; still closed after a reload.
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(rowOf(page, 'mixer')).toBeHidden()
    await page.reload()
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(rowOf(page, 'mixer')).toBeHidden()
    await toggleOf(page).click()
    await expect(rowOf(page, 'mixer')).toBeVisible()
    await page.reload()
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`its texts read clearly in ${theme}`, async ({ page }) => {
      await page.route('**/api/settings/app_settings/theme', (route) =>
        route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
      )
      await page.goto('/mixing?view=mixer')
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
          mixerName: css(
            sidebar?.querySelector(
              '[role="group"][aria-label="Console"] > p',
            ) ?? null,
            'color',
          ),
          view: css(row('service'), 'color'),
          current: css(row('mixer'), 'color'),
          currentFill: css(row('mixer'), 'backgroundColor'),
        }
      })
      expect(
        contrastRatio(colours.mixerName, colours.panel),
      ).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(colours.view, colours.panel)).toBeGreaterThanOrEqual(
        4.5,
      )
      expect(
        contrastRatio(colours.current, colours.currentFill),
      ).toBeGreaterThanOrEqual(4.5)
    })
  }

  test('the arrow keys and Enter move through it', async ({ page }) => {
    await page.goto('/mixing')
    const toggle = toggleOf(page)
    await toggle.focus()
    await page.keyboard.press('ArrowDown')
    await expect(rowOf(page, 'service')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(rowOf(page, 'mixer')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/view=mixer/)
    await expect(rowOf(page, 'mixer')).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('End')
    await expect(rowOf(page, 'agents')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(toggle).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('ArrowRight')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(rowOf(page, 'service')).toBeFocused()
  })

  test('expands on its height with a light fade, and not at all with reduced motion', async ({
    page,
  }) => {
    await page.goto('/mixing')
    const calm = await submenuTransition(page)
    expect(calm.property).toContain('grid-template-rows')
    expect(calm.property).toContain('opacity')
    expect(calm.duration).toBe('0.18s')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect((await submenuTransition(page)).property).toBe('none')
  })

  test('collapsed to icons, Mixing opens its views beside it', async ({
    page,
  }) => {
    await page.goto('/mixing')
    await page.getByTestId('sidebar-collapse-toggle').click()
    const mixing = page.getByTestId('sidebar-link-mixing')
    const flyout = page.getByTestId('sidebar-flyout')

    await mixing.hover()
    await expect(flyout).toBeVisible()
    await flyout.getByTestId('sidebar-mixing-view-stream').click()
    await expect(page).toHaveURL(/view=stream/)
    await expect(flyout).toHaveCount(0)

    // From the keyboard: the right arrow opens it on its first view; Escape goes back.
    await page.mouse.move(900, 500)
    await mixing.focus()
    await page.keyboard.press('ArrowRight')
    await expect(
      flyout.getByTestId('sidebar-mixing-view-service'),
    ).toBeFocused()
    await expect(
      flyout.getByTestId('sidebar-mixing-view-stream'),
    ).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('Escape')
    await expect(flyout).toHaveCount(0)
    await expect(mixing).toBeFocused()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('the menu shows the same views, and the page keeps its own row of them', async ({
      page,
    }) => {
      await page.goto('/mixing')
      await expect(page.getByTestId('mixing-view-service')).toBeVisible()
      await page.getByTestId('mobile-tab-more').tap()
      const row = rowOf(page, 'recordings')
      await expect(row).toBeVisible()
      expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await row.tap()
      await expect(page).toHaveURL(/view=recordings/)
      await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
        'data-open',
        'false',
      )
      await expect(page.getByTestId('mixing-view-recordings')).toHaveAttribute(
        'aria-selected',
        'true',
      )
    })
  })
})
