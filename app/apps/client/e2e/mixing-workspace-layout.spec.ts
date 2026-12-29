import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { openActionsMenu, selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { lastChangeId } from './helpers/change-rows'
import { expectBarsWhole } from './helpers/control-bar'
import { setMixingPane } from './helpers/mixing-panes'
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
    await selectAction(page, 'mixing-actions-menu', 'workspace-edit-layout')
    await expect(page.getByTestId('workspace-edit-toolbar')).toBeVisible()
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
    await selectAction(page, 'mixing-actions-menu', 'workspace-edit-layout')
    await page.getByTestId('workspace-reset-layout').click()
    await page.getByTestId('workspace-done-editing').click()
    const reset = await boxOf(page, 'mixing-pane-changes')
    const desk = await boxOf(page, 'mixing-view-panel-mixer')
    expect(reset.x).toBeGreaterThanOrEqual(desk.x + desk.width)
  })

  test('Changes is shown or hidden per view, from its name in the bar, its Close or the side column, and remembered', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const pane = page.getByTestId('mixing-pane-changes')
    // Its name in the bar, pressed while it is open.
    const tab = page.getByTestId('mixing-bar-pane-changes')
    await expect(pane).toBeVisible()
    await expect(tab).toHaveAttribute('aria-pressed', 'true')
    await pane.getByRole('button', { name: 'Close Changes' }).click()
    await expect(pane).toHaveCount(0)
    await expect(tab).toHaveText('Changes')
    await expect(tab).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(pane).toHaveCount(0)

    // Hidden in the Mixer view only: Routing & FX still has it.
    await openMixingView(page, 'console')
    await expect(pane).toBeVisible()
    // Recordings opens without it, and its name brings it in there too.
    await openMixingView(page, 'recordings')
    await expect(pane).toHaveCount(0)
    await tab.click()
    await expect(pane).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect(pane).toHaveCount(0)

    // Back in the Mixer view, Ctrl/Cmd+Alt+C shows it again.
    await openMixingView(page, 'mixer')
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect(pane).toBeVisible()

    // The side column also hides from its divider, as on the Bible's page,
    // and stays hidden after a reload. Its name in the bar says so: one state.
    const paneWidth = async () => (await pane.boundingBox())?.width ?? 0
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeLessThan(4)
    await expect(tab).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect.poll(paneWidth).toBeLessThan(4)
    await expect(tab).toHaveAttribute('aria-pressed', 'false')

    // Its name brings the column back, at the width it had.
    await tab.click()
    await expect.poll(paneWidth).toBeGreaterThan(200)
    await expect(tab).toHaveAttribute('aria-pressed', 'true')

    // So does the shortcut, and the divider again.
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeLessThan(4)
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect.poll(paneWidth).toBeGreaterThan(200)
    await expect(tab).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeLessThan(4)
    await page.getByTestId('workspace-last-column-toggle').click()
    await expect.poll(paneWidth).toBeGreaterThan(200)
    await expect(tab).toHaveAttribute('aria-pressed', 'true')
  })

  test('the bar keeps every button whole at every width: in it, or in More, and never twice', async ({
    page,
  }) => {
    // Romanian has the longer names.
    await setAppLanguage(page, 'ro')
    const bar = page.getByTestId('mixing-control-bar')
    /** In the bar's testid, in the menu's. */
    const buttons = [
      ['mixing-undo', 'mixing-menu-undo'],
      ['mixing-redo', 'mixing-menu-redo'],
      ['mixing-copy', 'mixing-menu-copy'],
      ['mixing-paste', 'mixing-menu-paste'],
      ['mixing-bar-pane-changes', 'mixing-pane-toggle-changes'],
      ['mixing-bar-pane-agent', 'mixing-pane-toggle-agent'],
    ]
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-strip-tabs')).toBeVisible()
    for (const width of [1920, 1440, 1280, 1024, 820, 768]) {
      await page.setViewportSize({ width, height: 800 })
      await expectBarsWhole(page)
      // At hand at every width, as icons, each with its name.
      for (const id of ['mixing-undo', 'mixing-redo']) {
        await expect(bar.getByTestId(id), `${id} at ${width}`).toBeVisible()
        await expect(bar.getByTestId(id)).toHaveText('')
        await expect(bar.getByTestId(id)).toHaveAccessibleName(/\S/)
      }

      const menu = await openActionsMenu(page, 'mixing-actions-menu')
      for (const [inBar, inMenu] of buttons) {
        const shown = await page.getByTestId(inBar).isVisible()
        await expect(
          menu.getByTestId(inMenu),
          `${inBar} at ${width}`,
        ).toHaveCount(shown ? 0 : 1)
      }
      // Used now and then: only there.
      for (const pane of ['browser', 'detail']) {
        await expect(bar.getByTestId(`mixing-bar-pane-${pane}`)).toHaveCount(0)
        await expect(
          menu.getByTestId(`mixing-pane-toggle-${pane}`),
        ).toBeVisible()
      }
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
      // What the mixer shows is chosen right over its faders, not in the page's bar; mute groups and Spill are in neither.
      await expect(bar.getByRole('tab')).toHaveCount(0)
      const own = page.getByTestId('mixer-bar')
      await expect(own.getByRole('tab')).toHaveText([
        'Canale',
        'Grupuri',
        'Ieșiri',
        'Efecte',
        'Toate',
      ])
      for (const row of [bar, own]) {
        await expect(row.getByTestId('mixing-mute-groups')).toHaveCount(0)
        await expect(
          row.locator('[data-testid^=mixing-dca-spill]'),
        ).toHaveCount(0)
      }
    }
  })

  test('on a tablet each pane has its tab, whole and with its icon, and every button takes a finger', async ({
    browser,
  }) => {
    const tablet = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
      isMobile: true,
    })
    const page = await tablet.newPage()
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing?view=mixer')
    const row = page.getByTestId('workspace-pinned').getByRole('tablist')
    const tabs = row.getByRole('tab')
    await expect(tabs).toHaveText([
      'Mixer',
      'Bibliotecă',
      'Detalii',
      'Modificări',
      'Asistent',
    ])
    await expect(tabs.locator('svg:visible')).toHaveCount(5)
    expect(
      await row.evaluate((track) => track.scrollWidth - track.clientWidth),
    ).toBeLessThanOrEqual(0)
    await expectBarsWhole(page)
    for (const id of [
      'mixing-undo',
      'mixing-redo',
      'mixing-actions-menu',
      'mixing-strip-tab-groups',
    ]) {
      const { width, height } = await boxOf(page, id)
      expect(Math.min(width, height), id).toBeGreaterThanOrEqual(44)
    }

    // In Agents the open terminals are in the view, under a bar that stays one row.
    await page.goto('/mixing?view=agents')
    await expect(page.getByTestId('mixing-terminal-new')).toBeVisible()
    await expect(async () => {
      const mixer = await boxOf(page, 'mixing-console-badge')
      const more = await boxOf(page, 'mixing-actions-menu')
      const bar = await boxOf(page, 'mixing-control-bar')
      const terminals = await boxOf(page, 'mixing-terminals-window')
      expect(more.y).toBeLessThan(mixer.y + mixer.height)
      expect(terminals.y).toBeGreaterThanOrEqual(bar.y + bar.height)
    }).toPass({ timeout: 15_000 })
    await tablet.close()
  })

  test('the faders and Undo stay where they are while the agent mixes, at every width', async ({
    page,
    request,
  }) => {
    /** Where they are at each width, the agent at work or not. */
    const places = async (isMixing: boolean) => {
      await page.goto('/mixing?view=mixer')
      const mark = page
        .getByTestId('mixing-agent-mark')
        .filter({ visible: true })
      const found: Record<number, unknown> = {}
      for (const width of [1920, 1440, 1366, 1280, 1024, 900]) {
        await page.setViewportSize({ width, height: 800 })
        await expect(mark, `${width}`).toHaveCount(isMixing ? 1 : 0)
        found[width] = [
          await boxOf(page, 'mixing-strip-ch/01-fader'),
          await boxOf(page, 'mixing-undo'),
        ]
      }
      return found
    }
    // Later than any change an earlier test made as the agent.
    await page.clock.install({ time: Date.now() + 10 * 60_000 })
    const before = await places(false)
    const res = await request.post('/api/mixing/test/apply-tracked', {
      data: {
        source: 'ai',
        changes: [
          {
            target: { kind: 'channel', number: 9 },
            param: 'level',
            value: -33,
          },
        ],
      },
    })
    expect(res.ok()).toBe(true)
    await page.clock.setSystemTime(Date.now())
    expect(await places(true)).toEqual(before)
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
    await setMixingPane(page, 'browser', true)
    await selectAction(page, 'mixing-actions-menu', 'workspace-edit-layout')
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

    // Two columns, two widths: the browser stays in the side column, as wide as
    // it was, and the view's column takes the rest; both reach the page's edge.
    const browser = await boxOf(page, 'mixing-pane-browser')
    const changes = await boxOf(page, 'mixing-pane-changes')
    const view = await boxOf(page, 'mixing-view-panel-console')
    expect(changes.y).toBeGreaterThan(view.y)
    const bar = await boxOf(page, 'mixing-actions-menu')
    const share = browser.width / (browser.width + changes.width)
    expect(share).toBeGreaterThan(0.25)
    expect(share).toBeLessThan(0.4)
    expect(browser.x).toBeGreaterThanOrEqual(changes.x + changes.width)
    expect(browser.x + browser.width).toBeGreaterThan(bar.x)
  })

  test('an arrangement made while the Browser had its column on the left keeps every move, and a Browser nobody moved opens on the right', async ({
    page,
  }) => {
    const openWith = async (columns: { id: string; panelIds: string[] }[]) => {
      await page.goto('/mixing?view=mixer')
      await page.evaluate(
        ([key, value]) => window.localStorage.setItem(key, value),
        [LAYOUT_KEY, JSON.stringify({ columns })],
      )
      await page.reload()
      await setMixingPane(page, 'browser', true)
      return {
        browser: await boxOf(page, 'mixing-pane-browser'),
        view: await boxOf(page, 'mixing-view-panel-mixer'),
        changes: await boxOf(page, 'mixing-pane-changes'),
      }
    }
    const untouched = { id: 'col-browser', panelIds: ['browser'] }
    const view = { id: 'col-view', panelIds: ['view', 'detail'] }

    // Only other panels were moved: they stay, wherever they were put.
    for (const moved of [
      [view, { id: 'col-side', panelIds: ['agent', 'changes'] }],
      [
        { id: 'col-view', panelIds: ['view', 'detail', 'changes'] },
        { id: 'col-side', panelIds: ['agent'] },
      ],
      [
        { id: 'col-4', panelIds: ['changes'] },
        view,
        { id: 'col-side', panelIds: ['agent'] },
      ],
      [{ id: 'col-view', panelIds: ['view', 'changes', 'agent', 'detail'] }],
    ]) {
      const { browser, view: channels } = await openWith([untouched, ...moved])
      expect(browser.x).toBeGreaterThanOrEqual(channels.x + channels.width)
      const others = ((await arrangement(page)) ?? [])
        .map((column) => column.filter((id) => id !== 'browser'))
        .filter((column) => column.length > 0)
      expect(others).toEqual(moved.map((column) => column.panelIds))
    }

    // Changes was put with the Browser on the left: both stay there.
    const chosen = await openWith([
      { id: 'col-browser', panelIds: ['browser', 'changes'] },
      view,
      { id: 'col-side', panelIds: ['agent'] },
    ])
    expect(chosen.browser.x + chosen.browser.width).toBeLessThanOrEqual(
      chosen.view.x,
    )
    expect(chosen.changes.x).toBeLessThan(chosen.view.x)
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
      // Loads the page three times and shows or hides every section three times.
      test.setTimeout(90_000)
      await page.setViewportSize(screen)
      await page.goto('/mixing?view=mixer')
      const desk = page.getByTestId('mixing-desk')
      await expect(desk).toBeVisible()
      const isPhone = screen.width < 1024
      const panes = ['browser', 'detail', 'changes', 'agent'] as const
      // On a computer the bar names them; on a phone each has its tab, shown
      // or not from the menu, which closes with each choice.
      const show = async (on: boolean) => {
        for (const pane of panes) {
          if (!isPhone) {
            await setMixingPane(page, pane, on)
            continue
          }
          await openActionsMenu(page, 'mixing-actions-menu')
          await expect(page.getByRole('menuitemcheckbox')).toHaveText([
            'Browser',
            'Detail',
            'Changes',
            'Agent',
          ])
          const item = page.getByTestId(`mixing-pane-toggle-${pane}`)
          if ((await item.getAttribute('aria-checked')) === String(on)) {
            await page.keyboard.press('Escape')
          } else await item.click()
          await expect(page.getByTestId(`workspace-tab-${pane}`)).toHaveCount(
            on ? 1 : 0,
          )
        }
      }

      // Taller, or (its strips at their least height, on a phone) higher up.
      const deskRoom = async () => {
        const box = await desk.boundingBox()
        return box ? box.height - box.y : 0
      }
      await show(true)
      if (isPhone) await page.getByTestId('workspace-tab-view').click()
      const before = await deskRoom()

      await show(false)
      // Only the channels are left, and they take the space.
      await expect(desk).toBeVisible()
      await expect.poll(deskRoom).toBeGreaterThan(before + 40)
      await page.getByTestId('mixing-control-bar').hover()

      // Left and loaded again: still hidden, and a change is still recorded and undone.
      await page.goto('/songs')
      await page.goto('/mixing?view=mixer')
      await expect(desk).toBeVisible()
      if (isPhone) {
        for (const pane of panes) {
          await expect(page.getByTestId(`workspace-tab-${pane}`)).toHaveCount(0)
        }
      } else {
        await expect(page.locator('[data-testid^="mixing-pane-"]')).toHaveCount(
          0,
        )
        // Their names are in the bar: beside the channels nothing is left, on
        // either side.
        const channels = await boxOf(page, 'mixing-desk')
        const bar = await boxOf(page, 'mixing-control-bar')
        expect(channels.x).toBeLessThan(bar.x + 8)
        expect(channels.x + channels.width).toBeGreaterThan(
          bar.x + bar.width - 8,
        )
        // The Browser opens on the right of them.
        await setMixingPane(page, 'browser', true)
        const [view, browser] = [
          await boxOf(page, 'mixing-view-panel-mixer'),
          await boxOf(page, 'mixing-pane-browser'),
        ]
        expect(browser.x).toBeGreaterThanOrEqual(view.x + view.width)
      }
      const since = await lastChangeId(request)
      const mute = page.getByTestId('mixing-strip-ch/03-mute')
      const was = (await mute.getAttribute('aria-pressed')) ?? ''
      await mute.click()
      await expect(mute).not.toHaveAttribute('aria-pressed', was)
      await expect.poll(() => lastChangeId(request)).toBeGreaterThan(since)
      // Changes is closed: Undo is in the bar, on a phone in the menu.
      if (isPhone) {
        await selectAction(page, 'mixing-actions-menu', 'mixing-menu-undo')
      } else await page.getByTestId('mixing-undo').click()
      await expect(mute).toHaveAttribute('aria-pressed', was)

      await show(true)
    })
  }
})
