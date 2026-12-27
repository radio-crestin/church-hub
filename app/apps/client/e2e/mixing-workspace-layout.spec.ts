import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { openActionsMenu } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { lastChangeId } from './helpers/change-rows'
import { openMixingView } from './helpers/open-mixing-view'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Mixing's panes as a Workspace, like the Bible's and the songs' (CH-280):
 * Changes on the right of the view, moved and hidden with "Arrange panels",
 * the layout kept over a reload, each pane shown or hidden per view, and on a
 * phone the view and the panes as tabs.
 */
test.use({ viewport: { width: 1440, height: 900 } })

const LAYOUT_KEY = 'workspace.mixing.layout'

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox()
  if (!box) throw new Error(`${testId} is not visible`)
  return box
}

/** The stored arrangement, as a list of columns of panel ids. */
async function arrangement(page: Page): Promise<string[][] | null> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { columns: { panelIds: string[] }[] }
    return parsed.columns.map((column) => column.panelIds)
  }, LAYOUT_KEY)
}

/** Drags with enough steps for dnd-kit to follow. */
async function dragTo(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 20 })
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
  // dnd-kit ignores every click for 50 ms after a drop; the page's own timer,
  // set after dnd-kit's, ends after it.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 50)))
}

async function usePracticeMixer(request: APIRequestContext) {
  const res = await connectFreshPracticeMixer(request)
  expect((await res.json()).data.state).toBe('connected')
}

test.describe('Mixing: the panes as a workspace', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await usePracticeMixer(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('Changes sits on the right of the view; moved with Arrange panels it stays there after a reload, and Reset puts it back', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
    const view = await boxOf(page, 'mixing-view-panel-mixer')
    const changes = await boxOf(page, 'mixing-pane-changes')
    expect(changes.x).toBeGreaterThanOrEqual(view.x + view.width)
    // Detail sits under the view.
    const detail = await boxOf(page, 'mixing-pane-detail')
    expect(detail.y).toBeGreaterThanOrEqual(view.y + view.height)

    // Arrange panels puts a handle on each pane: Changes dropped on the
    // view's left edge becomes a column of its own, left of the view.
    await page.getByTestId('workspace-edit-layout').click()
    await expect(page.getByTestId('workspace-edit-toolbar')).toBeVisible()
    await expect(page.getByTestId('workspace-edit-layout')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const grip = await boxOf(page, 'workspace-move-changes')
    const target = await boxOf(page, 'workspace-panel-view')
    await dragTo(
      page,
      { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
      { x: target.x + 12, y: target.y + target.height / 2 },
    )
    await expect
      .poll(async () => {
        const columns = (await arrangement(page)) ?? []
        const at = (id: string) =>
          columns.findIndex((column) => column.includes(id))
        return at('changes') >= 0 && at('changes') < at('view')
      })
      .toBe(true)
    await page.getByTestId('workspace-done-editing').click()
    await expect(page.getByTestId('workspace-edit-toolbar')).toHaveCount(0)

    const movedLeft = async () => {
      const pane = await boxOf(page, 'mixing-pane-changes')
      const desk = await boxOf(page, 'mixing-view-panel-mixer')
      return pane.x + pane.width <= desk.x
    }
    expect(await movedLeft()).toBe(true)
    await page.reload()
    await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
    expect(await movedLeft()).toBe(true)

    // Reset layout puts it back on the right.
    await page.getByTestId('workspace-edit-layout').click()
    await page.getByTestId('workspace-reset-layout').click()
    await page.getByTestId('workspace-done-editing').click()
    const reset = await boxOf(page, 'mixing-pane-changes')
    const desk = await boxOf(page, 'mixing-view-panel-mixer')
    expect(reset.x).toBeGreaterThanOrEqual(desk.x + desk.width)
  })

  test('Changes is shown or hidden per view, from the bar, its Close or the side column, and remembered', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const pane = page.getByTestId('mixing-pane-changes')
    const toggle = page.getByTestId('mixing-pane-toggle-changes')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await pane.getByRole('button', { name: 'Close Changes' }).click()
    await expect(pane).toHaveCount(0)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(pane).toHaveCount(0)

    // Hidden in the Mixer view only: Routing & FX still has it.
    await openMixingView(page, 'console')
    await expect(pane).toBeVisible()
    // Recordings opens without it, and the bar brings it in there too.
    await openMixingView(page, 'recordings')
    await expect(pane).toHaveCount(0)
    await toggle.click()
    await expect(pane).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect(pane).toHaveCount(0)

    // Back in the Mixer view, Ctrl/Cmd+Alt+C shows it again.
    await openMixingView(page, 'mixer')
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect(pane).toBeVisible()

    // The side column also hides from its divider, as on the Bible's page,
    // and stays hidden after a reload. The bar says so: one state.
    const paneWidth = async () => (await pane.boundingBox())?.width ?? 0
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeLessThan(4)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect.poll(paneWidth).toBeLessThan(4)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')

    // The bar brings the column back, at the width it had.
    await toggle.click()
    await expect.poll(paneWidth).toBeGreaterThan(200)
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')

    // So does the shortcut, and the divider again.
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeLessThan(4)
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect.poll(paneWidth).toBeGreaterThan(200)
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeLessThan(4)
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeGreaterThan(200)
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  })

  test('Changes resized from its divider keeps its width after a reload', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const pane = page.getByTestId('mixing-pane-changes')
    await expect(pane).toBeVisible()
    const before = await boxOf(page, 'mixing-pane-changes')
    // The column divider is the tall one just left of Changes.
    const dividers = await page.locator('[role="separator"]').all()
    let divider: {
      x: number
      y: number
      width: number
      height: number
    } | null = null
    for (const candidate of dividers) {
      const box = await candidate.boundingBox()
      if (box && box.height > 200 && box.x < before.x && box.x > before.x - 40)
        divider = box
    }
    if (!divider) throw new Error('no divider beside Changes')
    const x = divider.x + divider.width / 2
    const y = divider.y + divider.height / 2
    await dragTo(page, { x, y }, { x: x - 160, y })
    await expect
      .poll(async () => (await boxOf(page, 'mixing-pane-changes')).width)
      .toBeGreaterThan(before.width + 100)
    const resized = (await boxOf(page, 'mixing-pane-changes')).width

    await page.reload()
    await expect(pane).toBeVisible()
    await expect
      .poll(async () => (await boxOf(page, 'mixing-pane-changes')).width)
      .toBeGreaterThan(resized - 4)
    expect((await boxOf(page, 'mixing-pane-changes')).width).toBeLessThan(
      resized + 4,
    )
  })

  test('an old link to the Changes view opens Mixing on its first view, with Changes on the right', async ({
    page,
  }) => {
    await page.goto('/mixing?view=changes')
    await expect(page.getByTestId('mixing-view-panel-mixer')).toBeVisible()
    await expect(page.getByTestId('sidebar-mixing-view-mixer')).toHaveAttribute(
      'aria-current',
      'page',
    )
    const pane = await boxOf(page, 'mixing-pane-changes')
    const view = await boxOf(page, 'mixing-view-panel-mixer')
    expect(pane.x).toBeGreaterThanOrEqual(view.x + view.width)
  })

  test('Changes moved under the view shares its column, and the columns left fill the width', async ({
    page,
  }) => {
    await page.goto('/mixing?view=console')
    await page.getByTestId('mixing-pane-toggle-browser').click()
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await page.getByTestId('workspace-edit-layout').click()
    const grip = await boxOf(page, 'workspace-move-changes')
    const target = await boxOf(page, 'workspace-panel-view')
    await dragTo(
      page,
      { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
      {
        x: target.x + target.width / 2,
        y: target.y + target.height - 12,
      },
    )
    await expect
      .poll(async () => {
        const columns = (await arrangement(page)) ?? []
        return columns.some(
          (column) => column.includes('view') && column.includes('changes'),
        )
      })
      .toBe(true)
    await page.getByTestId('workspace-done-editing').click()

    // Two columns, two widths: the browser keeps its narrow share and the
    // view's column takes the rest, out to the page's edge.
    const browser = await boxOf(page, 'mixing-pane-browser')
    const changes = await boxOf(page, 'mixing-pane-changes')
    const view = await boxOf(page, 'mixing-view-panel-console')
    expect(changes.y).toBeGreaterThan(view.y)
    const bar = await boxOf(page, 'mixing-pane-toggle-changes')
    const share = browser.width / (browser.width + changes.width)
    expect(share).toBeGreaterThan(0.18)
    expect(share).toBeLessThan(0.34)
    expect(changes.x + changes.width).toBeGreaterThan(bar.x)
  })

  test('Settings › Mixing › Layout sets which views open with Changes', async ({
    page,
  }) => {
    await page.goto('/settings/mixing/layout')
    const mixer = page.getByTestId('mixing-setting-pane-mixer-changes')
    const recordings = page.getByTestId(
      'mixing-setting-pane-recordings-changes',
    )
    await expect(mixer).toHaveAttribute('aria-checked', 'true')
    await expect(recordings).toHaveAttribute('aria-checked', 'false')
    await recordings.click()
    await page.goto('/mixing?view=recordings')
    await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
  })

  test('on a phone the view and the panes are tabs, with no Arrange panels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(page.getByTestId('workspace-tab-view')).toHaveText('Mixer')
    await expect(page.getByTestId('workspace-edit-layout')).toHaveCount(0)

    await page.getByTestId('workspace-tab-changes').click()
    const pane = page.getByTestId('mixing-pane-changes')
    await expect(pane.getByTestId('mixing-changes-snapshot')).toBeVisible()
    await expect(page.getByTestId('mixing-desk')).toHaveCount(0)
    // No Close on a tab: the tabs switch it.
    await expect(
      pane.getByRole('button', { name: 'Close Changes' }),
    ).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)

    await page.getByTestId('workspace-tab-view').click()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
  })

  for (const screen of [
    { on: 'a computer', width: 1440, height: 900 },
    { on: 'a phone', width: 390, height: 844 },
  ]) {
    test(`every section hides with one press, stays hidden after a reload, and comes back with one: on ${screen.on}`, async ({
      page,
      request,
    }) => {
      // Loads the page three times and presses every toggle three times.
      test.setTimeout(90_000)
      await page.setViewportSize(screen)
      await page.goto('/mixing?view=mixer')
      const desk = page.getByTestId('mixing-desk')
      await expect(desk).toBeVisible()
      const isPhone = screen.width < 1024
      const sections = [
        ['mixing-bar-toggle-muteGroups', 'mixing-mute-groups'],
        ['mixing-bar-toggle-spill', 'mixing-dca-spill'],
        ...['browser', 'detail', 'changes', 'agent'].map((pane) => [
          `mixing-pane-toggle-${pane}`,
          isPhone ? `workspace-tab-${pane}` : `mixing-pane-${pane}`,
        ]),
      ] as [string, string][]

      // A computer has them as icons in the bar; a phone's top bar, by name
      // under its ⋯, which closes with each choice.
      const isOn = isPhone ? 'aria-checked' : 'aria-pressed'
      const toggles = isPhone
        ? page.getByRole('menuitemcheckbox')
        : page.getByTestId('mixing-section-toggles').getByRole('button')
      const openToggles = async () => {
        if (isPhone) await openActionsMenu(page, 'mixing-actions-menu')
        await expect(toggles).toHaveCount(sections.length)
      }
      const press = async (toggle: string) => {
        await openToggles()
        await page.getByTestId(toggle).click()
      }
      await openToggles()
      await expect(toggles).toHaveText(
        isPhone
          ? ['Mute groups', 'Spill', 'Browser', 'Detail', 'Changes', 'Agent']
          : ['', '', '', '', '', ''],
      )
      const hidden: string[] = []
      for (const [toggle] of sections) {
        const on = await page.getByTestId(toggle).getAttribute(isOn)
        if (on === 'false') hidden.push(toggle)
      }
      if (isPhone) await page.keyboard.press('Escape')

      // Taller, or (its strips at their least height, on a phone) higher up.
      const deskRoom = async () => {
        const box = await desk.boundingBox()
        return box ? box.height - box.y : 0
      }
      for (const [toggle, section] of sections) {
        if (hidden.includes(toggle)) await press(toggle)
        await expect(page.getByTestId(section)).toBeVisible()
      }
      if (isPhone) await page.getByTestId('workspace-tab-view').click()
      const before = await deskRoom()

      for (const [toggle, section] of sections) {
        await press(toggle)
        await expect(page.getByTestId(section)).toHaveCount(0)
      }
      // Only the channels are left, and they take the space.
      await expect(desk).toBeVisible()
      await expect.poll(deskRoom).toBeGreaterThan(before + 40)
      await page.getByTestId('mixing-control-bar').hover()

      // Left and loaded again: still hidden, and a change is still recorded and undone.
      await page.goto('/songs')
      await page.goto('/mixing?view=mixer')
      await expect(desk).toBeVisible()
      await openToggles()
      for (const [toggle, section] of sections) {
        await expect(page.getByTestId(toggle)).toHaveAttribute(isOn, 'false')
        await expect(page.getByTestId(section)).toHaveCount(0)
      }
      if (isPhone) await page.keyboard.press('Escape')
      const since = await lastChangeId(request)
      const mute = page.getByTestId('mixing-strip-ch/03-mute')
      const was = (await mute.getAttribute('aria-pressed')) ?? ''
      await mute.click()
      await expect(mute).not.toHaveAttribute('aria-pressed', was)
      await expect.poll(() => lastChangeId(request)).toBeGreaterThan(since)
      await page.getByTestId('mixing-undo').click()
      await expect(mute).toHaveAttribute('aria-pressed', was)

      for (const [toggle, section] of sections) {
        await press(toggle)
        await expect(page.getByTestId(section)).toBeVisible()
      }
    })
  }
})
