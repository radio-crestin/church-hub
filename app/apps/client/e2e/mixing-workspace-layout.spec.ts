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
import {
  closeMixingPane,
  type MixingPane,
  mixingPane,
  openStrip,
  setMixingPane,
} from './helpers/mixing-panes'
import { mixingTab, openMixingTab } from './helpers/mixing-tabs'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * What opens around Mixer's faders (CH-428): nothing until it is asked for. A
 * channel's name opens its sound under them, Changes and the agent open at
 * their right, one at a time, by name in the bar, and each device keeps them as
 * it left them. On a phone and a tablet each is a sheet over the faders. And
 * the bar over them, whole at every width.
 */
test.use({ viewport: { width: 1440, height: 900 } })

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox()
  if (!box) throw new Error(`${testId} is not visible`)
  return box
}

/**
 * The bar has put in More what has no room at the page's new width: it does so
 * as the page is laid out, just before an observer added later hears of it.
 */
async function barIsArranged(page: Page) {
  await page.getByTestId('mixing-control-bar').evaluate(
    (bar) =>
      new Promise<void>((done) => {
        new ResizeObserver((_, observer) => {
          observer.disconnect()
          done()
        }).observe(bar)
      }),
  )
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

test.describe('What opens around the faders', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await usePracticeMixer(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('Mixer opens on the faders alone, from edge to edge; a channel’s name opens its sound under them, which moves no fader', async ({
    page,
  }) => {
    await page.goto('/mixing')
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(
      page.locator('aside[data-testid^="mixing-pane-"]'),
    ).toHaveCount(0)
    const bar = await boxOf(page, 'mixing-control-bar')
    const desk = await boxOf(page, 'mixing-desk')
    expect(desk.x).toBeLessThan(bar.x + 8)
    expect(desk.x + desk.width).toBeGreaterThan(bar.x + bar.width - 8)

    const name = await boxOf(page, 'mixing-strip-ch/03-select')
    await openStrip(page, 'ch/03')
    const strip = await boxOf(page, 'mixing-strip-ch/03')
    const detail = await boxOf(page, 'mixing-pane-detail')
    expect(detail.y).toBeGreaterThanOrEqual(strip.y + strip.height)
    expect(await boxOf(page, 'mixing-strip-ch/03-select')).toEqual(name)
    await closeMixingPane(page, 'detail')
    await expect(page.getByTestId('mixing-strip-ch/03')).toHaveAttribute(
      'data-selected',
      'true',
    )
  })

  test('one panel at the right at a time, opened and closed by its name, its Close or its keys, and left so after a reload', async ({
    page,
  }) => {
    await page.goto('/mixing')
    const changes = page.getByTestId('mixing-bar-pane-changes')
    const agent = page.getByTestId('mixing-bar-pane-agent')
    await expect(changes).toHaveText('Changes')
    await expect(changes).toHaveAttribute('aria-pressed', 'false')

    await changes.click()
    await expect(mixingPane(page, 'changes')).toBeVisible()
    await expect(changes).toHaveAttribute('aria-pressed', 'true')
    const view = await boxOf(page, 'mixing-view-panel-mixer')
    const pane = await boxOf(page, 'mixing-pane-changes')
    expect(pane.x).toBeGreaterThanOrEqual(view.x + view.width)

    // The agent takes its place; the channel's sound stays under the faders.
    await openStrip(page, 'ch/03')
    await agent.click()
    await expect(mixingPane(page, 'agent')).toBeVisible()
    await expect(mixingPane(page, 'changes')).toHaveCount(0)
    await expect(mixingPane(page, 'detail')).toBeVisible()
    await expect(changes).toHaveAttribute('aria-pressed', 'false')

    await page.reload()
    await expect(mixingPane(page, 'agent')).toBeVisible()
    await expect(mixingPane(page, 'detail')).toBeVisible()
    // Around Mixer only: Recordings has none of them.
    await openMixingTab(page, 'recordings')
    await expect(page.getByTestId('mixing-recordings')).toBeVisible()
    await expect(
      page
        .locator('aside[data-testid^="mixing-pane-"]')
        .filter({ visible: true }),
    ).toHaveCount(0)
    await openMixingTab(page, 'mixer')
    await expect(mixingPane(page, 'agent')).toBeVisible()

    await closeMixingPane(page, 'agent')
    await expect(agent).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect(mixingPane(page, 'changes')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect(mixingPane(page, 'changes')).toHaveCount(0)
    await page.reload()
    await expect(mixingPane(page, 'detail')).toBeVisible()
    await expect(mixingPane(page, 'changes')).toHaveCount(0)
  })

  test('the column at the right also shuts from its divider, and its name in the bar says so', async ({
    page,
  }) => {
    await page.goto('/mixing')
    await setMixingPane(page, 'changes', true)
    const name = page.getByTestId('mixing-bar-pane-changes')
    const width = async () =>
      (await mixingPane(page, 'changes').boundingBox())?.width ?? 0
    const divider = page.getByTestId('workspace-last-column-toggle')
    await divider.click()
    await expect.poll(width).toBeLessThan(4)
    await expect(name).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect.poll(width).toBeLessThan(4)
    await expect(name).toHaveAttribute('aria-pressed', 'false')

    // Its name brings the column back at the width it had; so do its keys, and the divider.
    await name.click()
    await expect.poll(width).toBeGreaterThan(200)
    await expect(name).toHaveAttribute('aria-pressed', 'true')
    await divider.click()
    await expect.poll(width).toBeLessThan(4)
    await page.keyboard.press('ControlOrMeta+Alt+KeyC')
    await expect.poll(width).toBeGreaterThan(200)
    await divider.click()
    await expect.poll(width).toBeLessThan(4)
    await divider.click()
    await expect.poll(width).toBeGreaterThan(200)
    await expect(name).toHaveAttribute('aria-pressed', 'true')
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
      // Listen is one press at every width.
      await expect(bar.getByTestId('mixing-open-listen')).toBeVisible()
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

  test('the bar comes to rest at every width, also where a button just fits', async ({
    page,
  }) => {
    // Were a part wider in the bar than out of it, it would fit and not fit
    // by turns, and the buttons would jump for as long as the page is open.
    await page.goto('/mixing')
    await expect(page.getByTestId('mixing-strip-tabs')).toBeVisible()
    const { changes, restless } = await page
      .getByTestId('mixing-control-bar')
      .evaluate(async (bar) => {
        const frame = () => new Promise((done) => requestAnimationFrame(done))
        const inBar = () =>
          [...bar.querySelectorAll<HTMLElement>('[data-bar-part]')]
            .filter((part) => getComputedStyle(part).visibility === 'visible')
            .map((part) => part.dataset.barPart)
            .join()
        const restless: string[] = []
        const at = async (width: number) => {
          bar.style.width = `${width}px`
          await frame()
          await frame()
          const seen = new Set<string>()
          for (let i = 0; i < 3; i++) {
            seen.add(inBar())
            await frame()
          }
          if (seen.size > 1)
            restless.push(`${width}px: ${[...seen].join(' / ')}`)
          return [...seen].sort().join('/')
        }
        // Every 20 px, and pixel by pixel where what it shows changes.
        let changes = 0
        const widest = bar.clientWidth
        let before = await at(widest)
        for (let width = widest - 20; width > 400; width -= 20) {
          const now = await at(width)
          if (now !== before) {
            changes++
            for (let near = width + 19; near > width; near--) await at(near)
          }
          before = now
        }
        return { changes, restless }
      })
    expect(restless).toEqual([])
    // Copy and Paste, Changes, the configuration and Agent each went in More.
    expect(changes).toBeGreaterThan(2)
  })

  test('on a tablet every button takes a finger, and what opens is a sheet over the faders', async ({
    browser,
  }) => {
    const tablet = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
      isMobile: true,
    })
    const page = await tablet.newPage()
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing')
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expectBarsWhole(page)
    for (const id of [
      'mixing-tab-agents',
      'mixing-tabs-list-button',
      'mixing-undo',
      'mixing-redo',
      'mixing-open-listen',
      'mixing-actions-menu',
      'mixing-strip-tab-groups',
    ]) {
      const { width, height } = await boxOf(page, id)
      expect(Math.min(width, height), id).toBeGreaterThanOrEqual(44)
    }
    await page.getByTestId('mixing-strip-ch/03-select').tap()
    await expect(
      page.getByTestId('mixing-pane-sheet').getByTestId('mixing-detail'),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('mixing-pane-sheet')).toBeHidden()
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
        await barIsArranged(page)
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
    await setMixingPane(page, 'changes', true)
    const pane = page.getByTestId('mixing-pane-changes')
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

  test('an old link to the Changes view opens Mixer', async ({ page }) => {
    await page.goto('/mixing?view=changes')
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(mixingTab(page, 'mixer')).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  for (const screen of [
    { on: 'a computer', width: 1440, height: 900 },
    { on: 'a phone', width: 390, height: 844 },
  ]) {
    const isPhone = screen.width < 1024

    test(`opening and closing each panel changes nothing on the mixer, and a change made with them closed is undone from there, on ${screen.on}`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize(screen)
      await page.goto('/mixing')
      const desk = page.getByTestId('mixing-desk')
      await expect(desk).toBeVisible()
      const since = await lastChangeId(request)
      const open: Record<Exclude<MixingPane, 'guides'>, () => Promise<void>> = {
        detail: () => page.getByTestId('mixing-strip-ch/03-select').click(),
        agent: () => page.getByTestId('mixing-bar-pane-agent').click(),
        changes: () =>
          isPhone
            ? selectAction(
                page,
                'mixing-actions-menu',
                'mixing-pane-toggle-changes',
              )
            : page.getByTestId('mixing-bar-pane-changes').click(),
      }
      for (const pane of ['detail', 'agent', 'changes'] as const) {
        await open[pane]()
        await expect(mixingPane(page, pane)).toBeVisible()
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
          pane,
        ).toBe(true)
        await closeMixingPane(page, pane)
        await expect(desk).toBeVisible()
      }
      expect(await lastChangeId(request)).toBe(since)

      const mute = page.getByTestId('mixing-strip-ch/03-mute')
      const was = (await mute.getAttribute('aria-pressed')) ?? ''
      await mute.click()
      await expect(mute).not.toHaveAttribute('aria-pressed', was)
      await expect.poll(() => lastChangeId(request)).toBeGreaterThan(since)
      if (isPhone) {
        await selectAction(page, 'mixing-actions-menu', 'mixing-menu-undo')
      } else await page.getByTestId('mixing-undo').click()
      await expect(mute).toHaveAttribute('aria-pressed', was)
    })
  }
})
