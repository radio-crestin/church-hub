import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { stopMusic } from './helpers/stop-music'

/**
 * Mixing's views in the sidebar: a submenu under Mixing, in the views' order,
 * the current view selected, open on Mixing and closed on every other page,
 * shown beside the row on hover (and always while the sidebar is collapsed),
 * the arrow keys, the same tree in the phone's menu, and a calm expand that
 * reduced motion turns off.
 */

const VIEWS = [
  'mixer',
  'service',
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

  test('goes to each view, marks the current one, and folds from its chevron', async ({
    page,
  }) => {
    await page.goto('/mixing')
    const toggle = toggleOf(page)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // One way to switch on a wide window: the control bar has no views of its own.
    await expect(page.getByTestId('mixing-view-mixer')).toHaveCount(0)

    // Its views in their order, with no mixer headings among them.
    await expect(
      page.getByTestId('main-sidebar').locator('[data-submenu-row]'),
    ).toHaveText([
      'Mixer',
      'Service',
      'Routing & FX',
      'Recordings',
      'Rooms',
      'Stream',
      'Settings',
      'Agents',
    ])
    await expect(
      page.getByTestId('main-sidebar').getByText('Virtual mixer'),
    ).toHaveCount(0)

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
    await page.getByTestId('mixing-setup-section-safety').click()
    await expect(page).toHaveURL(/section=safety/)
    await expect(rowOf(page, 'settings')).toHaveAttribute(
      'aria-current',
      'page',
    )

    // Folded, its views are out of sight and out of the tab order, and nothing
    // is stored about it: it is open again the next time Mixing opens.
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(rowOf(page, 'mixer')).toBeHidden()
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).filter((key) => key.includes('submenu')),
      ),
    ).toEqual([])
    await page.reload()
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(rowOf(page, 'mixer')).toBeVisible()

    // A click on Mixing itself opens it too.
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await page.getByTestId('sidebar-link-mixing').click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  test('a click on Mixing opens its views, and every way to another page closes them', async ({
    page,
  }) => {
    const sidebar = page.getByTestId('main-sidebar')
    const toggle = toggleOf(page)
    const openMixing = async () => {
      await page.getByTestId('sidebar-link-mixing').click()
      await expect(page).toHaveURL(/\/mixing/)
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      // All of it in sight, though Mixing is the sidebar's last page.
      await expect(rowOf(page, 'agents')).toBeInViewport({ ratio: 1 })
      await rowOf(page, 'stream').click()
      await expect(page).toHaveURL(/view=stream/)
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    }
    const expectClosed = async (url: RegExp) => {
      await expect(page).toHaveURL(url)
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expect(rowOf(page, 'mixer')).toBeHidden()
      await expect(page.getByTestId('sidebar-flyout')).toHaveCount(0)
    }

    await page.goto('/songs')
    await expectClosed(/\/songs/)

    await openMixing()
    await sidebar.getByTestId('sidebar-link-bible').click()
    await expectClosed(/\/bible/)

    await openMixing()
    await page.keyboard.press('F5')
    await expectClosed(/\/songs/)

    await openMixing()
    await page.getByTestId('sidebar-notifications-bell').click()
    await expectClosed(/\/notifications/)

    await openMixing()
    // Back over the view, then over Mixing.
    await page.goBack()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await page.goBack()
    await expectClosed(/\/notifications/)
    await page.reload()
    await expectClosed(/\/notifications/)
  })

  test('a double click on Mixing opens Mixing, not the view that slides under the pointer', async ({
    page,
  }) => {
    // Short enough that opening the views scrolls them under the pointer.
    await page.setViewportSize({ width: 1280, height: 620 })
    await page.goto('/songs')
    const mixing = page.getByTestId('sidebar-link-mixing')
    await mixing.scrollIntoViewIfNeeded()
    const box = (await mixing.boundingBox())!
    const at = [box.x + box.width / 2, box.y + box.height / 2] as const
    await page.mouse.click(...at)
    // The pointer hasn't moved, and a view is under it now.
    await expect
      .poll(() =>
        page.evaluate(
          ([x, y]) =>
            !!document
              .elementFromPoint(x, y)
              ?.closest('[data-testid^="sidebar-mixing-view-"]'),
          [...at],
        ),
      )
      .toBe(true)
    const url = page.url()
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
    expect(page.url()).toBe(url)
    // A click of its own still opens a view.
    await rowOf(page, 'recordings').click()
    await expect(page).toHaveURL(/view=recordings/)
  })

  test('a still pointer never brings the views back, and Escape hides them wherever the focus is', async ({
    page,
  }) => {
    // Short enough that opening the views scrolls Mixing away from the pointer.
    await page.setViewportSize({ width: 1280, height: 620 })
    await page.goto('/songs')
    const mixing = page.getByTestId('sidebar-link-mixing')
    const flyout = page.getByTestId('sidebar-flyout')
    await mixing.scrollIntoViewIfNeeded()
    await mixing.click()
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
    // Another page without the mouse, as a shortcut does: Mixing folds and
    // slides back under the pointer, and nothing hovered it.
    await page.goBack()
    await expect(page).toHaveURL(/\/songs/)
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'false')
    await expect
      .poll(() => mixing.evaluate((el) => el.matches(':hover')))
      .toBe(true)
    // Longer than the fold and the hover delay together.
    await page.waitForTimeout(600)
    await expect(flyout).toHaveCount(0)

    // A pointer that moves again, still on the row, is hovering it.
    const row = (await mixing.boundingBox())!
    await page.mouse.move(row.x + 40, row.y + row.height / 2, { steps: 4 })
    await expect(flyout).toBeVisible()

    // Moved onto it again, the views show; the focus is already elsewhere.
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await page.mouse.move(900, 300)
    await mixing.hover()
    await expect(flyout).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(flyout).toHaveCount(0)
  })

  test('hovering Mixing from another page shows its views beside it, and no other row moves', async ({
    page,
  }) => {
    await page.goto('/songs')
    const mixing = page.getByTestId('sidebar-link-mixing')
    const flyout = page.getByTestId('sidebar-flyout')
    const rows = page
      .getByTestId('main-sidebar')
      .locator('nav [data-testid^="sidebar-link-"]')
    const places = () =>
      rows.evaluateAll((all) =>
        all.map((el) => {
          const { top, height } = el.getBoundingClientRect()
          return `${el.getAttribute('data-testid')} ${top} ${height}`
        }),
      )
    // Scrolled to already, so hovering scrolls nothing.
    await mixing.scrollIntoViewIfNeeded()
    const before = await places()
    expect(before.length).toBeGreaterThan(5)

    await mixing.hover()
    await expect(flyout).toBeVisible()
    expect(await places()).toEqual(before)
    await expect(flyout.locator('[data-submenu-row]')).toHaveCount(VIEWS.length)

    // Away from both, it goes.
    await page.mouse.move(900, 300)
    await expect(flyout).toHaveCount(0)

    await mixing.hover()
    await flyout.getByTestId('sidebar-mixing-view-recordings').click()
    await expect(page).toHaveURL(/view=recordings/)
    await expect(flyout).toHaveCount(0)
    await expect(toggleOf(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(rowOf(page, 'recordings')).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('crossing Mixing quickly shows nothing, and a diagonal way to the list keeps it, in a short window too', async ({
    page,
  }) => {
    // Nothing under Mixing that comes and goes, which would move it up: the
    // music another spec left loaded, the row for an online service that
    // doesn't answer.
    await stopMusic(page)
    await page.route('**/api/backend/status', (route) =>
      route.fulfill({ json: { data: null } }),
    )
    await page.setViewportSize({ width: 1280, height: 560 })
    await page.goto('/songs')
    const mixing = page.getByTestId('sidebar-link-mixing')
    const flyout = page.getByTestId('sidebar-flyout')
    await mixing.scrollIntoViewIfNeeded()
    const row = (await mixing.boundingBox())!
    const middle = { x: row.x + 60, y: row.y + row.height / 2 }

    // Every flyout that ever shows is counted, however short.
    await page.evaluate(() => {
      const seen = window as unknown as { flyouts: number }
      seen.flyouts = 0
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes)
          for (const node of addedNodes)
            if (
              node instanceof Element &&
              node.matches('[data-testid="sidebar-flyout"]')
            )
              seen.flyouts += 1
      }).observe(document.body, { childList: true })
    })
    await page.mouse.move(middle.x, middle.y - 80)
    await page.mouse.move(middle.x, middle.y, { steps: 3 })
    await page.mouse.move(middle.x + 500, middle.y - 80, { steps: 3 })
    // The time a rest on the row would have taken, and more.
    await page.evaluate(() => new Promise((done) => setTimeout(done, 400)))
    expect(
      await page.evaluate(
        () => (window as unknown as { flyouts: number }).flyouts,
      ),
    ).toBe(0)

    await page.mouse.move(middle.x, middle.y)
    await expect(flyout).toBeVisible()
    const list = (await flyout.boundingBox())!
    expect(list.y).toBeGreaterThanOrEqual(0)
    expect(list.y + list.height).toBeLessThanOrEqual(560)

    // Up over the rows above Mixing, to the list's first view.
    const first = flyout.getByTestId('sidebar-mixing-view-mixer')
    const target = (await first.boundingBox())!
    expect(target.y + target.height).toBeLessThan(row.y)
    const to = { x: target.x + 20, y: target.y + target.height / 2 }
    for (let step = 1; step <= 12; step++) {
      await page.mouse.move(
        middle.x + ((to.x - middle.x) * step) / 12,
        middle.y + ((to.y - middle.y) * step) / 12,
      )
      await page.evaluate(() => new Promise((done) => setTimeout(done, 40)))
    }
    await expect(flyout).toBeVisible()
    await page.mouse.down()
    await page.mouse.up()
    await expect(page).toHaveURL(/\/mixing/)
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
          view: css(row('service'), 'color'),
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

  test('the arrow keys and Enter move through it', async ({ page }) => {
    await page.goto('/mixing')
    const toggle = toggleOf(page)
    await toggle.focus()
    await page.keyboard.press('ArrowDown')
    await expect(rowOf(page, 'mixer')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(rowOf(page, 'service')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/view=service/)
    await expect(rowOf(page, 'service')).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('End')
    await expect(rowOf(page, 'agents')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(toggle).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('ArrowRight')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(rowOf(page, 'mixer')).toBeFocused()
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

    // From another page too: a click goes there, and leaving hides the list.
    await page.getByTestId('sidebar-link-songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await mixing.hover()
    await expect(flyout).toBeVisible()
    await page.mouse.move(900, 500)
    await expect(flyout).toHaveCount(0)
    await mixing.click()
    await expect(page).toHaveURL(/\/mixing/)
    await page.getByTestId('sidebar-link-songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await expect(flyout).toHaveCount(0)
    await page.goto('/mixing?view=stream')

    // From the keyboard: the right arrow opens it on its first view; Escape goes back.
    await page.mouse.move(900, 500)
    await mixing.focus()
    await page.keyboard.press('ArrowRight')
    await expect(flyout.getByTestId('sidebar-mixing-view-mixer')).toBeFocused()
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
      await expect(page.getByTestId('mixing-view-mixer')).toBeVisible()
      await page.getByTestId('phone-menu-button').tap()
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

    test('the chevron opens the views without leaving the page, and a tap on Mixing goes there', async ({
      page,
    }) => {
      await page.goto('/songs')
      await page.getByTestId('phone-menu-button').tap()
      const toggle = toggleOf(page)
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await toggle.tap()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await expect(rowOf(page, 'agents')).toBeInViewport({ ratio: 1 })
      await expect(page).toHaveURL(/\/songs/)
      await expect(page.getByTestId('sidebar-flyout')).toHaveCount(0)

      await page.getByTestId('sidebar-link-mixing').tap()
      await expect(page).toHaveURL(/\/mixing/)
      await page.getByTestId('phone-menu-button').tap()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await expect(rowOf(page, 'mixer')).toHaveAttribute('aria-current', 'page')
    })
  })
})
