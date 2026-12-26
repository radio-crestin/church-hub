import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { stopMusic } from './helpers/stop-music'

/**
 * Mixing's views in the sidebar: a submenu under Mixing, in the views' order,
 * the current view selected, open on Mixing and closed on every other page,
 * unfolded under the row on hover (a sidebar collapsed to icons widens for
 * it), the arrow keys, the same tree in the phone's menu, and a calm expand that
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

const expectOpen = (page: Page, open: boolean) =>
  expect(toggleOf(page)).toHaveAttribute('aria-expanded', String(open))

const rowOf = (page: Page, view: string) =>
  page.getByTestId(`sidebar-mixing-view-${view}`)

/** The views showing under Mixing, also where the sidebar has no chevron. */
const expectOpenViews = (page: Page, open: boolean) =>
  expect(
    page
      .getByRole('group', { name: 'Mixing views', includeHidden: true })
      .locator('..'),
  ).toHaveAttribute('data-open', String(open))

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
    await mixing.scrollIntoViewIfNeeded()
    await mixing.click()
    await expect(page).toHaveURL(/\/mixing/)
    await expectOpen(page, true)
    // Another page without the mouse, as a shortcut does: Mixing folds and
    // slides back under the pointer, and nothing hovered it.
    await page.goBack()
    await expect(page).toHaveURL(/\/songs/)
    await expectOpen(page, false)
    await expect
      .poll(() => mixing.evaluate((el) => el.matches(':hover')))
      .toBe(true)
    // Longer than the fold and the hover delay together.
    await page.waitForTimeout(600)
    await expectOpen(page, false)

    // A pointer that moves again, still on the row, is hovering it.
    const row = (await mixing.boundingBox())!
    await page.mouse.move(row.x + 40, row.y + row.height / 2, { steps: 4 })
    await expectOpen(page, true)

    // Moved onto it again, the views show; the focus is already elsewhere.
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await page.mouse.move(900, 300)
    await expectOpen(page, false)
    await mixing.hover()
    await expectOpen(page, true)
    await page.keyboard.press('Escape')
    await expectOpen(page, false)
  })

  test('hovering Mixing from another page unfolds its views under it, inside the sidebar, and leaving folds them', async ({
    page,
  }) => {
    await page.goto('/songs')
    const sidebar = page.getByTestId('main-sidebar')
    const mixing = page.getByTestId('sidebar-link-mixing')
    await mixing.scrollIntoViewIfNeeded()
    await expectOpen(page, false)

    await mixing.hover()
    await expectOpen(page, true)
    for (const view of VIEWS) await expect(rowOf(page, view)).toBeVisible()
    await expect(rowOf(page, 'agents')).toBeInViewport({ ratio: 1 })
    // Each view under Mixing and within the sidebar's edges, nothing beside it.
    await expect(page.locator('[data-submenu-row]')).toHaveCount(VIEWS.length)
    const side = (await sidebar.boundingBox())!
    let above = (await mixing.boundingBox())!
    for (const view of VIEWS) {
      const box = (await rowOf(page, view).boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(above.y + above.height)
      expect(box.x).toBeGreaterThanOrEqual(side.x)
      expect(box.x + box.width).toBeLessThanOrEqual(side.x + side.width)
      above = box
    }
    await expect(page).toHaveURL(/\/songs/)

    // Down the list it stays; away from both, it folds.
    await rowOf(page, 'agents').hover()
    await page.waitForTimeout(600)
    await expectOpen(page, true)
    await page.mouse.move(900, 300)
    await expectOpen(page, false)
    await expect(rowOf(page, 'mixer')).toBeHidden()

    await mixing.hover()
    await expectOpen(page, true)
    await rowOf(page, 'recordings').click()
    await expect(page).toHaveURL(/view=recordings/)
    await page.mouse.move(900, 300)
    // Past the time the views take to fold.
    await page.waitForTimeout(600)
    await expectOpen(page, true)
    await expect(rowOf(page, 'recordings')).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('a click on the chevron while hovering keeps the views open, the next one folds them', async ({
    page,
  }) => {
    await page.goto('/songs')
    const toggle = toggleOf(page)
    await toggle.scrollIntoViewIfNeeded()
    await toggle.hover()
    await expectOpen(page, true)
    // Past the time a click still counts as the one that opened them.
    await page.waitForTimeout(600)
    await toggle.click()
    await page.mouse.move(900, 300)
    // Past the time the views take to fold.
    await page.waitForTimeout(600)
    await expectOpen(page, true)
    await toggle.click()
    await expectOpen(page, false)
    await expect(page).toHaveURL(/\/songs/)
  })

  test('in a short window, crossing Mixing unfolds nothing, and a click aimed at Mixing opens Mixing', async ({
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
    await mixing.scrollIntoViewIfNeeded()
    const row = (await mixing.boundingBox())!
    const middle = { x: row.x + 60, y: row.y + row.height / 2 }

    // Every time the views unfold is counted, however short.
    await page.evaluate(() => {
      const seen = window as unknown as { unfolded: number }
      seen.unfolded = 0
      new MutationObserver(() => {
        seen.unfolded += 1
      }).observe(document.querySelector('[data-testid="main-sidebar"]')!, {
        subtree: true,
        attributeFilter: ['aria-expanded'],
      })
    })
    await page.mouse.move(middle.x, middle.y - 80)
    await page.mouse.move(middle.x, middle.y, { steps: 3 })
    await page.mouse.move(middle.x + 500, middle.y - 80, { steps: 3 })
    // The time a rest on the row would have taken, and more.
    await page.waitForTimeout(400)
    expect(
      await page.evaluate(
        () => (window as unknown as { unfolded: number }).unfolded,
      ),
    ).toBe(0)

    // Resting on it, the views slide under the pointer; a click then was
    // aimed at Mixing.
    await page.mouse.move(middle.x, middle.y)
    await expect
      .poll(
        () =>
          page.evaluate(
            ([x, y]) =>
              !!document.elementFromPoint(x, y)?.closest('[data-submenu-row]'),
            [middle.x, middle.y] as const,
          ),
        { intervals: [20] },
      )
      .toBe(true)
    await page.mouse.down()
    await page.mouse.up()
    await expect(page).toHaveURL(/\/mixing$/)
    await expect(rowOf(page, 'mixer')).toHaveAttribute('aria-current', 'page')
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

  test('collapsed to icons, the sidebar widens for the views while Mixing is hovered', async ({
    page,
  }) => {
    await page.goto('/songs')
    await page.getByTestId('sidebar-collapse-toggle').click()
    await page.mouse.move(900, 500)
    const list = page.getByTestId('main-sidebar').locator('nav')
    const main = page.locator('main')
    const mixing = page.getByTestId('sidebar-link-mixing')
    const width = async () => (await list.boundingBox())!.width
    await expect.poll(width).toBeLessThan(100)
    await mixing.scrollIntoViewIfNeeded()
    const pageWas = await main.boundingBox()
    const rowWas = (await mixing.boundingBox())!

    // Inside it, under Mixing, with the page on screen left where it was.
    await mixing.hover()
    await expect(rowOf(page, 'agents')).toBeInViewport({ ratio: 1 })
    expect(await width()).toBeGreaterThanOrEqual(224)
    await expect(mixing).toContainText('Mixing')
    const side = (await list.boundingBox())!
    const agents = (await rowOf(page, 'agents').boundingBox())!
    expect(agents.x + agents.width).toBeLessThanOrEqual(side.x + side.width)
    expect(await main.boundingBox()).toEqual(pageWas)
    expect((await mixing.boundingBox())!.y).toBeLessThanOrEqual(rowWas.y)

    await page.mouse.move(900, 500)
    await expect(rowOf(page, 'mixer')).toBeHidden()
    await expect.poll(width).toBeLessThan(100)

    // A view followed, it is icons again.
    await mixing.hover()
    await rowOf(page, 'stream').click()
    await expect(page).toHaveURL(/view=stream/)
    await expect(rowOf(page, 'stream')).toBeHidden()
    await expect.poll(width).toBeLessThan(100)

    // From the keyboard: the right arrow opens it on its first view; Escape goes back.
    await page.mouse.move(900, 500)
    await mixing.focus()
    await page.keyboard.press('ArrowRight')
    await expect(rowOf(page, 'mixer')).toBeFocused()
    await expect(rowOf(page, 'stream')).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('Escape')
    await expect(rowOf(page, 'mixer')).toBeHidden()
    await expect(mixing).toBeFocused()
  })

  for (const collapsed of [false, true]) {
    const sidebarIs = collapsed ? 'collapsed to icons' : 'open'

    test(`with the sidebar ${sidebarIs}, a click on Mixing that the views unfold under still opens Mixing`, async ({
      page,
    }) => {
      // Short enough that unfolding slides Mixing away from the pointer.
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.goto('/songs')
      if (collapsed) await page.getByTestId('sidebar-collapse-toggle').click()
      await page.mouse.move(900, 500)
      await page.getByTestId('sidebar-link-mixing').hover()
      // Pressed on Mixing, let go once the views are where it was.
      await page.mouse.down()
      await expectOpenViews(page, true)
      await page.waitForTimeout(250)
      await page.mouse.up()
      await expect(page).toHaveURL(/\/mixing$/)
      await expectOpenViews(page, true)
    })

    test(`with the sidebar ${sidebarIs}, a click on another page after hovering Mixing opens that page`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 720 })
      for (const [id, path] of [
        ['livestream', '/livestream'],
        ['song_key', '/song-key'],
      ]) {
        await page.goto('/songs')
        const main = page.getByTestId('main-sidebar')
        if (collapsed && (await main.getAttribute('data-collapsed')) !== 'true')
          await page.getByTestId('sidebar-collapse-toggle').click()
        await page.mouse.move(900, 500)
        await page.getByTestId('sidebar-link-mixing').hover()
        await expect(rowOf(page, 'agents')).toBeInViewport({ ratio: 1 })
        // Onto its name, and only then, past the time the views take to fold, a click.
        const row = (await page
          .getByTestId(`sidebar-link-${id}`)
          .boundingBox())!
        await page.mouse.move(row.x + 100, row.y + row.height / 2, { steps: 4 })
        await page.waitForTimeout(700)
        await page.mouse.down()
        await page.mouse.up()
        await expect(page).toHaveURL(new RegExp(path))
      }
    })

    test(`with the sidebar ${sidebarIs}, another page opened without the mouse folds the hovered views`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 1080 })
      await page.goto('/bible')
      if (collapsed) await page.getByTestId('sidebar-collapse-toggle').click()
      await page.getByTestId('sidebar-link-songs').click()
      await expect(page).toHaveURL(/\/songs/)
      await page.getByTestId('sidebar-link-mixing').hover()
      await expectOpenViews(page, true)
      await page.goBack()
      await expect(page).toHaveURL(/\/bible/)
      await expectOpenViews(page, false)
      // The mouse still rests on Mixing: nothing brings them back.
      await page.waitForTimeout(600)
      await expectOpenViews(page, false)
      // Moved again, still on the row, it is hovering it.
      const row = (await page.getByTestId('sidebar-link-mixing').boundingBox())!
      await page.mouse.move(row.x + 30, row.y + row.height / 2, { steps: 4 })
      await expectOpenViews(page, true)
    })
  }

  test("resting on the edge of a Mixing row the window cuts, the views don't fold by themselves", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 640 })
    await page.goto('/songs')
    const mixing = page.getByTestId('sidebar-link-mixing')
    const list = page.getByTestId('main-sidebar').locator('nav')
    // Half of Mixing's row shows at the list's bottom edge.
    await mixing.scrollIntoViewIfNeeded()
    await list.evaluate((nav) => {
      const row = nav.querySelector('[data-testid="sidebar-link-mixing"]')!
      const { top, height } = row.getBoundingClientRect()
      nav.scrollTop -= nav.getBoundingClientRect().bottom - (top + height / 2)
    })
    const edge = (await list.boundingBox())!
    const row = (await mixing.boundingBox())!
    expect(row.y + row.height).toBeGreaterThan(edge.y + edge.height)
    await page.mouse.move(row.x + 60, edge.y + edge.height - 6)
    await page.mouse.move(row.x + 60, edge.y + edge.height - 4)
    await expectOpenViews(page, true)
    await page.waitForTimeout(900)
    await expectOpenViews(page, true)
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

      await page.getByTestId('sidebar-link-mixing').tap()
      await expect(page).toHaveURL(/\/mixing/)
      await page.getByTestId('phone-menu-button').tap()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await expect(rowOf(page, 'mixer')).toHaveAttribute('aria-current', 'page')
    })
  })
})
