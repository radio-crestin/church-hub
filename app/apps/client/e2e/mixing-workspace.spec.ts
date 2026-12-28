import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { actionsMenuItem, selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The Mixing workspace (docs/design/mixing.md) against the practice mixer:
 * the control bar and its views, panes remembered per view, one selection
 * every pane follows, the shared value control (a drag is one change), undo
 * and redo, Settings' sections and the app's mixing settings, and the phone layout.
 */

const LEAD_VOX = { kind: 'channel', number: 13 } as const
/** The shortcut's modifier as the app shows it on this computer. */
const MOD = process.platform === 'darwin' ? 'Cmd' : 'Ctrl'

interface LoggedChange {
  id: number
  change: { target: unknown; param: string; value: unknown }
  before: unknown
  after: unknown
}

async function usePracticeMixer(request: APIRequestContext) {
  const res = await connectFreshPracticeMixer(request)
  expect((await res.json()).data.state).toBe('connected')
}

async function setLevel(request: APIRequestContext, value: number) {
  const res = await request.post('/api/mixing/apply', {
    data: { changes: [{ target: LEAD_VOX, param: 'level', value }] },
  })
  expect(res.ok()).toBe(true)
}

async function leadVoxLevel(request: APIRequestContext): Promise<number> {
  const res = await request.get('/api/mixing/state')
  const { channels } = (await res.json()).data as {
    channels: { number: number; level: number }[]
  }
  return channels.find((strip) => strip.number === 13)?.level ?? Number.NaN
}

/** The log's changes newer than `after`, oldest first. */
async function changesSince(
  request: APIRequestContext,
  after: number,
): Promise<LoggedChange[]> {
  const res = await request.get('/api/mixing/changes?limit=50')
  const { changes } = (await res.json()).data as { changes: LoggedChange[] }
  return changes.filter((change) => change.id > after).reverse()
}

async function newestChangeId(request: APIRequestContext): Promise<number> {
  const res = await request.get('/api/mixing/changes?limit=1')
  return ((await res.json()).data.changes[0]?.id as number | undefined) ?? 0
}

/** Strip size is a Mixing setting: chosen in Settings › Mixing › Layout, then the Mixer view opens again. */
async function chooseStripSize(
  page: Page,
  size: 'Compact' | 'Standard' | 'Tall',
) {
  await page.goto('/settings/mixing/layout')
  await page
    .getByTestId('mixing-strip-size')
    .getByRole('button', { name: size })
    .click()
  await page.goto('/mixing?view=mixer')
}

/** Leaves focus on the page itself, as after a click on empty space. */
async function blur(page: Page) {
  await page.evaluate(() =>
    (document.activeElement as HTMLElement | null)?.blur(),
  )
}

test.describe('Mixing workspace', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await usePracticeMixer(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the sidebar, the number keys and Tab switch views, and each view keeps its panes', async ({
    page,
  }) => {
    await page.goto('/mixing')
    const bar = page.getByTestId('mixing-control-bar')
    await expect(bar.getByTestId('mixing-console-badge')).toContainText(
      'Practice mixer',
    )
    await expect(bar.getByTestId('mixing-console-badge')).toContainText(
      'practice',
    )
    // Mixing opens on the Mixer view, with the Detail pane; Stream, with the browser.
    await expect(page.getByTestId('sidebar-mixing-view-mixer')).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)

    await blur(page)
    await page.keyboard.press('5')
    await expect(page).toHaveURL(/view=stream/)
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-detail')).toHaveCount(0)

    await page.keyboard.press('1')
    await expect(page).not.toHaveURL(/view=/)
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    // Shown here, the browser stays in the Mixer view after a reload.
    await setMixingPane(page, 'browser', true)
    await page.reload()
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Alt+KeyB')
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)

    // Tab moves the focus, as everywhere; it is no view's key.
    await blur(page)
    await page.keyboard.press('Tab')
    await expect(page).not.toHaveURL(/view=/)
    await blur(page)
    await page.keyboard.press('5')
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await page
      .getByTestId('mixing-pane-browser')
      .getByRole('button', { name: 'Close Browser' })
      .click()
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)

    // Routing & FX: the console's own routing, effects and snapshots.
    await page.keyboard.press('2')
    await expect(page).toHaveURL(/view=console/)
    await expect(page.getByTestId('mixing-routing-fx')).toBeVisible()
    // Changes is a pane on its right, as in the Mixer view, not a view of its own.
    await expect(page.getByTestId('sidebar-mixing-view-changes')).toHaveCount(0)
    await expect(
      page.getByTestId('mixing-pane-changes').getByTestId('mixing-changes'),
    ).toBeVisible()
    await page.keyboard.press('3')
    await expect(page).toHaveURL(/view=recordings/)
    await expect(page.getByTestId('mixing-recordings')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-changes')).toHaveCount(0)
    await page.keyboard.press('4')
    await expect(page.getByTestId('mixing-rooms')).toBeVisible()
    await page.keyboard.press('5')
    await expect(page.getByTestId('mixing-place-broadcast')).toBeVisible()
    await expect(page.getByTestId('mixing-hostfx')).toBeVisible()
    await page.keyboard.press('6')
    await expect(page.getByTestId('mixing-saved-consoles')).toBeVisible()
  })

  test("Settings' sections hold the devices and playbooks, and lead to Mixing's settings", async ({
    page,
  }) => {
    // Loads a page ten times.
    test.setTimeout(90_000)
    await page.goto('/mixing?view=settings')
    const devices = page.getByTestId('mixing-setup-section-devices')
    await expect(devices).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('mixing-setup-devices')).toBeVisible()
    await expect(page.getByTestId('mixing-phones')).toBeVisible()
    // Each section says what it holds, in words, never a raw text key.
    await expect(page.getByTestId('mixing-setup-devices')).toContainText(
      'The mixer this computer uses',
    )
    // No strip to choose here: only the panes that need none are on the edge.
    await expect(page.getByTestId('workspace-edge-tab-agent')).toBeVisible()
    await expect(page.getByTestId('workspace-edge-tab-changes')).toBeVisible()
    await expect(page.getByTestId('workspace-edge-tab-browser')).toHaveCount(0)
    await expect(page.getByTestId('workspace-edge-tab-detail')).toHaveCount(0)

    // The preacher's channel is one row among the mixer's own settings.
    await expect(
      page.getByRole('combobox', { name: 'Preacher’s channel' }),
    ).toBeVisible()
    await page.getByTestId('mixing-setup-section-playbooks').click()
    await expect(page.getByTestId('mixing-playbooks')).toBeVisible()
    // The terminals are a view of their own now (Mixing › Agents).
    await expect(
      page.getByTestId('mixing-setup-section-terminals'),
    ).toHaveCount(0)
    // No section is centred: it starts beside the rail.
    const nav = await devices.boundingBox()
    const panel = await page.getByTestId('mixing-setup-playbooks').boundingBox()
    if (!nav || !panel) throw new Error('Settings has no size')
    expect(panel.x - (nav.x + nav.width)).toBeLessThan(48)

    // This device's Mixing settings live in Settings › Mixing.
    await page.getByTestId('mixing-setup-settings-link').click()
    await expect(page).toHaveURL(/\/settings\/mixing$/)
    await page.getByTestId('settings-overview-layout').click()
    await expect(page).toHaveURL(/\/settings\/mixing\/layout$/)

    // Layout: the panes each view opens with on a wide screen.
    await page.goto('/settings/mixing/layout')
    const mixerAgent = page.getByTestId('mixing-setting-pane-mixer-agent')
    await expect(mixerAgent).toHaveAttribute('aria-checked', 'false')
    await expect(
      page.getByTestId('mixing-setting-pane-mixer-detail'),
    ).toHaveAttribute('aria-checked', 'true')
    await mixerAgent.click()
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-pane-agent')).toBeVisible()
    // Closed from the bar, the setting follows.
    await setMixingPane(page, 'agent', false)
    await page.goto('/settings/mixing/layout')
    await expect(mixerAgent).toHaveAttribute('aria-checked', 'false')

    // Settings: strip size; the strips get narrower with it.
    await chooseStripSize(page, 'Compact')
    await expect(page.getByTestId('mixing-desk')).toHaveAttribute(
      'data-strip-size',
      'compact',
    )
    await expect(page.getByTestId('mixing-strip-ch/13')).toHaveClass(/w-16/)
    await expect(page.getByTestId('mixing-strip-ch/13-pan')).toHaveCount(0)
  })

  for (const size of [
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
  ]) {
    test(`nothing sits under the panes, a channel selected or not, at ${size.width}×${size.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(size)
      await page.goto('/mixing?view=mixer')
      await setMixingPane(page, 'detail', false)
      const strip = page.getByTestId('mixing-strip-ch/01')
      const boxOf = async () => {
        const box = await strip.boundingBox()
        if (!box) throw new Error('the strip has no size')
        return box
      }
      const before = await boxOf()
      expect(size.height - (before.y + before.height)).toBeLessThanOrEqual(24)
      await expect(page.getByTestId('mixing-copy')).toBeDisabled()
      await page.getByTestId('mixing-strip-ch/01-select').click()
      await expect(strip).toHaveAttribute('data-selected', 'true')
      await expect(page.getByTestId('mixing-copy')).toBeEnabled()
      expect(await boxOf()).toEqual(before)
      // Nor does the page scroll to show them whole.
      expect(
        await page.getByTestId('mixing-page').evaluate((el) => {
          const scroller = el.closest('[class*="overflow-y-auto"]')
          return scroller ? scroller.scrollHeight - scroller.clientHeight : -1
        }),
      ).toBe(0)
    })
  }

  test('one selection: the strip, the Detail pane and the Changes follow it', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    const leadVox = page.getByTestId('mixing-strip-ch/13')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(leadVox).toHaveAttribute('data-selected', 'true')
    await expect(
      page
        .getByTestId('mixing-pane-detail')
        .getByRole('heading', { name: 'Detail · Lead Vox' }),
    ).toBeVisible()
    await expect(page.getByTestId('mixing-detail')).toHaveAttribute(
      'data-target',
      'channel:13',
    )

    // How the fader works is its level's tooltip; the fader has none, over the Mute buttons.
    await page.getByTestId('mixing-strip-ch/13-level').hover()
    await expect(page.getByRole('tooltip')).toContainText(
      'Lead Vox fader: how loud it is in the mix',
    )

    // ← → move the selection along the strips.
    await page.getByTestId('mixing-strip-ch/13-select').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('mixing-strip-ch/14')).toHaveAttribute(
      'data-selected',
      'true',
    )
    await expect(leadVox).toHaveAttribute('data-selected', 'false')
    await page.keyboard.press('ArrowLeft')
    await expect(leadVox).toHaveAttribute('data-selected', 'true')

    // Changes highlights the selected strip's changes.
    const before = await leadVoxLevel(request)
    const lastId = await newestChangeId(request)
    await setLevel(request, before === -12 ? -14 : -12)
    try {
      const [change] = await changesSince(request, lastId)
      if (!change) throw new Error('the change was not logged')
      await expect(
        page.getByTestId(`mixing-change-${change.id}`),
      ).toHaveAttribute('data-selected', 'true')
    } finally {
      await setLevel(request, before)
    }
  })

  test("the Detail pane shows the selected strip's device chain, and its controls reach the mixer", async ({
    page,
    request,
  }) => {
    const valueOf = async (param: string) => {
      const res = await request.get('/api/mixing/params?target=channel:13')
      const list = (await res.json()).data as {
        param: string
        value: unknown
      }[]
      return list.find((info) => info.param === param)?.value
    }
    const eqOn = await valueOf('eq/on')
    const threshold = await valueOf('gate/thr')
    try {
      await page.goto('/mixing?view=mixer')
      await page.getByTestId('mixing-strip-ch/13-select').click()
      const detail = page.getByTestId('mixing-detail')
      await expect(detail).toHaveAttribute('data-target', 'channel:13')
      // Its setup, then in signal order: input, gate, EQ, compressor, insert, sends.
      const kinds = () =>
        detail
          .locator('section[data-testid^="mixing-device-"]')
          .evaluateAll((panels) =>
            panels.map((panel) => panel.getAttribute('data-testid')),
          )
      await expect
        .poll(kinds)
        .toEqual([
          'mixing-device-setup',
          'mixing-device-input',
          'mixing-device-gate',
          'mixing-device-eq',
          'mixing-device-dyn',
          'mixing-device-insert',
          'mixing-device-sends',
        ])
      await expect(detail.getByTestId('mixing-eq-curve')).toBeAttached()

      await detail.getByTestId('mixing-device-eq-on').click()
      await expect.poll(() => valueOf('eq/on')).toBe(!eqOn)

      const gate = detail.getByTestId('mixing-device-gate')
      await gate
        .getByRole('button', { name: 'Type a value for Threshold' })
        .click()
      await page
        .getByRole('textbox', { name: 'Type a value for Threshold' })
        .fill('-40')
      await page.keyboard.press('Enter')
      await expect.poll(() => valueOf('gate/thr')).toBe(-40)

      // Folded, a device shows only its title row.
      await gate.getByTestId('mixing-device-gate-fold').click()
      await expect(
        gate.getByRole('button', { name: 'Type a value for Threshold' }),
      ).toHaveCount(0)

      // A bus has no gate; the pane follows the selection.
      await page.getByTestId('mixing-strip-bus/01-select').click()
      await expect(detail).toHaveAttribute('data-target', 'bus:1')
      await expect(detail.getByTestId('mixing-device-eq')).toBeAttached()
      await expect(detail.getByTestId('mixing-device-gate')).toHaveCount(0)
    } finally {
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            { target: LEAD_VOX, param: 'eq/on', value: eqOn },
            { target: LEAD_VOX, param: 'gate/thr', value: threshold },
          ],
        },
      })
    }
  })

  test('a fader drag is one change, and Undo and Redo in the control bar take it back', async ({
    page,
    request,
  }) => {
    await setLevel(request, -10)
    try {
      await page.goto('/mixing')
      const fader = page.getByTestId('mixing-strip-ch/13-fader')
      const level = page.getByTestId('mixing-strip-ch/13-level')
      await expect(level).toHaveText('-10.0 dB')
      const lastId = await newestChangeId(request)

      await fader.scrollIntoViewIfNeeded()
      const box = await fader.boundingBox()
      if (!box) throw new Error('the fader has no size')
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y - 40, { steps: 20 })
      await page.mouse.up()
      await expect(level).not.toHaveText('-10.0 dB')
      // The drag's last value may still be on its way: wait until the console has what the fader shows.
      const shown = Number.parseFloat((await level.textContent()) ?? '')
      await expect
        .poll(async () => (await leadVoxLevel(request)).toFixed(1))
        .toBe(shown.toFixed(1))
      const dragged = await leadVoxLevel(request)
      expect(dragged).toBeGreaterThan(-10)
      // A drag moves in clear steps: half a dB around the mix, never 0.1 dB jitter.
      expect(Number.isInteger(dragged * 2)).toBe(true)

      // Twenty moves, one row in the log: from where it started to where it stopped.
      await expect
        .poll(async () =>
          (await changesSince(request, lastId)).map((change) => ({
            param: change.change.param,
            before: change.before,
            after: change.after,
          })),
        )
        .toEqual([{ param: 'level', before: -10, after: dragged }])

      const undo = page.getByTestId('mixing-undo')
      await expect(undo).toHaveAccessibleName(
        /^Undo Lead Vox · Fader, back to -10\.0 dB/,
      )
      await undo.click()
      await expect.poll(() => leadVoxLevel(request)).toBe(-10)
      const redo = page.getByTestId('mixing-redo')
      await expect(redo).toHaveAccessibleName(
        `Redo Lead Vox · Fader, back to ${dragged.toFixed(1)} dB (${MOD}+Shift+Z)`,
      )
      await expect(redo).toBeEnabled()
      await blur(page)
      await page.keyboard.press('ControlOrMeta+Shift+KeyZ')
      await expect.poll(() => leadVoxLevel(request)).toBe(dragged)
      // Undo after Redo takes the redo back, once the redo has finished (Undo is enabled again).
      await expect(undo).toHaveAccessibleName(
        /^Undo Lead Vox · Fader, back to -10\.0 dB/,
      )
      await expect(undo).toBeEnabled()
      await page.keyboard.press('ControlOrMeta+KeyZ')
      await expect.poll(() => leadVoxLevel(request)).toBe(-10)

      // Double-click resets to 0 dB; Shift with an arrow takes a fine step.
      await fader.dblclick()
      await expect.poll(() => leadVoxLevel(request)).toBe(0)
      await fader.focus()
      await page.keyboard.press('Shift+ArrowDown')
      await expect(level).toHaveText('-0.1 dB')
      await expect.poll(() => leadVoxLevel(request)).toBeCloseTo(-0.1, 2)
    } finally {
      await setLevel(request, -10)
    }
  })

  test('a held arrow key is one change, ending where the key was let go', async ({
    page,
    request,
  }) => {
    await setLevel(request, -10)
    try {
      await page.goto('/mixing')
      const fader = page.getByTestId('mixing-strip-ch/13-fader')
      const level = page.getByTestId('mixing-strip-ch/13-level')
      await expect(level).toHaveText('-10.0 dB')
      const lastId = await newestChangeId(request)

      await fader.focus()
      // A key held down: the browser repeats keydown, then one keyup.
      for (let i = 0; i < 5; i++) await page.keyboard.down('ArrowUp')
      await page.keyboard.up('ArrowUp')
      // Five 1 dB steps, each from the last: the fader ends at -5 and keeps it until the strip shows it.
      await expect(fader).toHaveAttribute('aria-valuenow', '-5')
      const shown = -5
      await expect
        .poll(async () => (await leadVoxLevel(request)).toFixed(1))
        .toBe(shown.toFixed(1))
      await expect
        .poll(async () =>
          (await changesSince(request, lastId)).map((change) => ({
            param: change.change.param,
            before: change.before,
            after: Number((change.after as number).toFixed(1)),
          })),
        )
        .toEqual([{ param: 'level', before: -10, after: shown }])
      await expect(level).toHaveText(`${shown.toFixed(1)} dB`)
      await expect.poll(() => leadVoxLevel(request)).toBe(shown)
      await expect(page.getByTestId('mixing-redo')).toBeDisabled()
      await page.getByTestId('mixing-undo').click()
      await expect.poll(() => leadVoxLevel(request)).toBe(-10)
      await expect(page.getByTestId('mixing-redo')).toHaveAccessibleName(
        `Redo Lead Vox · Fader, back to ${shown.toFixed(1)} dB (${MOD}+Shift+Z)`,
      )
    } finally {
      await setLevel(request, -10)
    }
  })

  test('the page never blinks out when the first change of the session arrives', async ({
    page,
    request,
  }) => {
    // A row asking for texts the page didn't load (the effects' catalog, for
    // their values) suspends the whole page: it hides, and a held fader loses its keys.
    await page.addInitScript(() => {
      new MutationObserver((changes) => {
        for (const { target } of changes) {
          const el = target as HTMLElement
          if (
            el.dataset.testid === 'mixing-page' &&
            el.style.display === 'none'
          )
            document.documentElement.dataset.mixingBlinked = 'true'
        }
      }).observe(document, {
        attributes: true,
        attributeFilter: ['style'],
        subtree: true,
      })
    })
    await page.goto('/mixing')
    const changes = page.getByTestId('mixing-pane-changes')
    await expect(changes).toBeVisible()
    try {
      await setLevel(request, -12)
      await expect(
        changes.locator('[data-testid^="mixing-change-"]').first(),
      ).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expect(page.locator('html')).not.toHaveAttribute(
        'data-mixing-blinked',
        'true',
      )
    } finally {
      await setLevel(request, -10)
    }
  })

  test('a held arrow key keeps climbing while the strips read back an older level', async ({
    page,
    request,
  }) => {
    await setLevel(request, -10)
    try {
      await page.goto('/mixing')
      const fader = page.getByTestId('mixing-strip-ch/13-fader')
      const level = page.getByTestId('mixing-strip-ch/13-level')
      await expect(level).toHaveText('-10.0 dB')

      // Each read of the strips answers with the level from before the hold: a read
      // begun before the console had the last step, landing after it was sent.
      const stale = await (await request.get('/api/mixing/state')).text()
      let served = 0
      await page.route('**/api/mixing/state', async (route) => {
        await route.fulfill({ contentType: 'application/json', body: stale })
        served++
      })
      await fader.focus()
      for (let i = 0; i < 5; i++) {
        const before = served
        await page.keyboard.down('ArrowUp')
        await expect
          .poll(() => served, {
            message: 'each step reaches the console and is read back',
          })
          .toBeGreaterThan(before)
        // Let the old read render before the next repeat.
        await page.evaluate(
          () =>
            new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            ),
        )
      }
      await expect(fader).toHaveAttribute('aria-valuenow', '-5')
      await expect.poll(() => leadVoxLevel(request)).toBe(-5)

      await page.unroute('**/api/mixing/state')
      await page.keyboard.up('ArrowUp')
      await expect(level).toHaveText('-5.0 dB')
    } finally {
      await page.unroute('**/api/mixing/state')
      await setLevel(request, -10)
    }
  })

  test('tapping an EQ handle selects its band and changes nothing', async ({
    page,
    request,
  }) => {
    const eqOnOf = async () => {
      const res = await request.get('/api/mixing/params?target=channel:13')
      const list = (await res.json()).data as {
        param: string
        value: unknown
      }[]
      return list.find((info) => info.param === 'eq/on')?.value
    }
    const eqOn = await eqOnOf()
    try {
      await page.goto('/mixing?view=mixer')
      await page.getByTestId('mixing-strip-ch/13-select').click()
      const detail = page.getByTestId('mixing-detail')
      await expect(detail).toHaveAttribute('data-target', 'channel:13')
      const lastId = await newestChangeId(request)

      // The low cut (band 1, no gain) and a bell (band 2): a tap only selects.
      for (const band of [1, 2]) {
        const handle = detail.getByTestId(`mixing-eq-handle-${band}`)
        await handle.click()
        await expect(handle).toHaveAttribute('data-selected', 'true')
      }
      // A change made after the taps: once it is logged, a tap's would be too.
      await detail.getByTestId('mixing-device-eq-on').click()
      await expect.poll(() => eqOnOf()).toBe(!eqOn)
      await expect
        .poll(async () =>
          (await changesSince(request, lastId)).map((c) => c.change.param),
        )
        .toEqual(['eq/on'])
    } finally {
      await request.post('/api/mixing/apply', {
        data: { changes: [{ target: LEAD_VOX, param: 'eq/on', value: eqOn }] },
      })
    }
  })

  test("a pane opened on a wide screen is a tab on a phone, and the phone's tab isn't kept", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    await setMixingPane(page, 'browser', true)
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()

    // On a phone the view comes first, and each pane is a tab: not the browser opened above, nor the wide screen's Detail pane.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(page.getByTestId('mixing-control-bar')).toBeVisible()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-detail')).toHaveCount(0)
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
    await page.getByTestId('workspace-tab-agent').click()
    await expect(page.getByTestId('mixing-pane-agent')).toBeVisible()
    await expect(page.getByTestId('mixing-desk')).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('mixing-control-bar')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-agent')).toHaveCount(0)
    await expect(page.getByTestId('mixing-desk')).toBeVisible()

    // Back on the wide screen, the view is as it was left there.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-agent')).toHaveCount(0)
    await setMixingPane(page, 'browser', false)
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
  })

  test('a strip in the Mixer view sets its pan with the same control, typed or dragged', async ({
    page,
    request,
  }) => {
    await chooseStripSize(page, 'Standard')
    const pan = page.getByTestId('mixing-strip-ch/13-pan')
    await pan
      .getByRole('button', { name: 'Type a value for Lead Vox pan' })
      .click()
    await page
      .getByRole('textbox', { name: 'Type a value for Lead Vox pan' })
      .fill('-30')
    await page.keyboard.press('Enter')
    await expect(pan).toContainText('L30')
    await expect
      .poll(async () => {
        const res = await request.get('/api/mixing/state')
        const { channels } = (await res.json()).data as {
          channels: { number: number; pan: number }[]
        }
        return channels.find((strip) => strip.number === 13)?.pan
      })
      .toBe(-30)
    await pan.getByRole('slider').dblclick()
    await expect(pan).toContainText('C')

    // Dragged, the pan moves by tens; with Shift, by ones.
    const knob = pan.getByRole('slider')
    const box = await knob.boundingBox()
    if (!box) throw new Error('the pan has no size')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 23, { steps: 6 })
    const coarse = Number(await knob.getAttribute('aria-valuenow'))
    expect(coarse).toBeGreaterThan(0)
    expect(coarse % 10).toBe(0)
    await page.keyboard.down('Shift')
    await page.mouse.move(x, y - 60, { steps: 6 })
    const fine = Number(await knob.getAttribute('aria-valuenow'))
    await page.keyboard.up('Shift')
    await page.mouse.up()
    expect(fine).toBeGreaterThan(coarse)
    expect(fine % 10).not.toBe(0)
    await knob.dblclick()
    await expect(pan).toContainText('C')
    await chooseStripSize(page, 'Tall')
    await expect(page.getByTestId('mixing-strip-ch/13')).toHaveClass(
      /w-\[88px\]/,
    )

    // Tall strips show the EQ curve and switch each device on or off.
    await expect(
      page.getByRole('img', { name: 'Lead Vox EQ curve' }),
    ).toBeVisible()
    const eqSwitch = page.getByTestId('mixing-strip-ch/13-chain-eq')
    const wasOn = (await eqSwitch.getAttribute('aria-pressed')) === 'true'
    await eqSwitch.click()
    await expect(eqSwitch).toHaveAttribute('aria-pressed', String(!wasOn))
    await eqSwitch.click()
    await expect(eqSwitch).toHaveAttribute('aria-pressed', String(wasOn))
  })

  test('Settings › Consoles lists the practice mixer, renames it and forgets it', async ({
    page,
    request,
  }) => {
    try {
      await page.goto('/mixing?view=settings')
      const card = page.getByTestId('mixing-saved-consoles')
      const row = card.locator(
        '[data-testid^="mixing-saved-console-"][data-active="true"]',
      )
      await expect(row).toContainText('Practice mixer')
      await expect(row).toContainText('Connected')

      await row.getByRole('button', { name: 'Rename Practice mixer' }).click()
      const name = row.getByRole('textbox', { name: 'Console name' })
      await name.fill('Rehearsal desk')
      await name.press('Enter')
      await expect(row).toContainText('Rehearsal desk')
      await expect(page.getByTestId('mixing-console-badge')).toContainText(
        'Rehearsal desk',
      )

      await row.getByRole('button', { name: 'Forget Rehearsal desk' }).click()
      await page
        .getByTestId('mixing-forget-console')
        .getByRole('button', { name: 'Forget' })
        .click()
      await expect(card).not.toContainText('Rehearsal desk')
      await expect(page.getByTestId('mixing-console-badge')).toHaveAttribute(
        'data-state',
        'disconnected',
      )
    } finally {
      await usePracticeMixer(request)
    }
  })

  test('on a short laptop screen the strips keep their size above the Detail pane, and the page scrolls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    for (const size of ['Standard', 'Tall'] as const) {
      await chooseStripSize(page, size)
      await page.getByTestId('mixing-strip-ch/13-select').click()
      await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
      const strip = page.getByTestId('mixing-strip-ch/13')
      const fader = await page
        .getByTestId('mixing-strip-ch/13-fader')
        .boundingBox()
      const mute = await strip
        .getByRole('button', { name: /Mute/ })
        .boundingBox()
      const box = await strip.boundingBox()
      const detail = await page.getByTestId('mixing-pane-detail').boundingBox()
      if (!fader || !mute || !box || !detail) throw new Error('no size')
      // The fader keeps its height and never covers the Mute button or the Detail pane.
      expect(fader.height, size).toBeGreaterThanOrEqual(112)
      expect(fader.y + fader.height, size).toBeLessThanOrEqual(mute.y)
      expect(box.y + box.height, size).toBeLessThanOrEqual(detail.y)
    }
  })

  test.describe('on a phone', () => {
    // A phone has a touch screen: the 44px rows are for touch (`touch:h-11`), not for a narrow window.
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('on a phone Copy and Paste are in the menu by name, onto one channel after another', async ({
      page,
      request,
    }) => {
      const strip = (number: number) => ({ kind: 'channel', number })
      const eqOn = async (number: number) => {
        const res = await request.get(
          `/api/mixing/params?target=channel:${number}`,
        )
        const list = (await res.json()).data as {
          param: string
          value: unknown
        }[]
        return list.find((info) => info.param === 'eq/on')?.value
      }
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            { target: strip(1), param: 'eq/on', value: false },
            { target: strip(2), param: 'eq/on', value: true },
            { target: strip(3), param: 'eq/on', value: true },
          ],
        },
      })
      await page.goto('/mixing')
      await page.getByTestId('mixing-strip-ch/01-select').tap()
      const copy = await actionsMenuItem(
        page,
        'mixing-actions-menu',
        'mixing-copy',
      )
      await expect(copy).toContainText('Copy')
      expect((await copy.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await copy.tap()
      for (const number of [2, 3]) {
        await page.getByTestId(`mixing-strip-ch/0${number}-select`).tap()
        await selectAction(page, 'mixing-actions-menu', 'mixing-paste')
        await page
          .getByTestId('mixing-paste-strip-dialog')
          .getByRole('button', { name: 'Paste' })
          .tap()
        await expect.poll(() => eqOn(number)).toBe(false)
      }
    })

    test('on a phone the views are one tap away, strips are compact and the panes are tabs', async ({
      page,
    }) => {
      await page.goto('/mixing')
      // No pane opens by itself on a phone.
      await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
      // It opens on the Mixer view; Routing & FX is one tap away, and back.
      const mixer = page.getByTestId('mixing-view-mixer')
      await expect(mixer).toHaveAttribute('aria-selected', 'true')
      const routing = page.getByTestId('mixing-view-console')
      expect((await routing.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await routing.click()
      await expect(page).toHaveURL(/view=console/)
      await mixer.click()
      await expect(page).not.toHaveURL(/view=/)
      await expect(page.getByTestId('mixing-pane-detail')).toHaveCount(0)
      // Whatever size was chosen on a computer, a phone shows compact strips.
      await expect(page.getByTestId('mixing-desk')).toHaveAttribute(
        'data-strip-size',
        'compact',
      )

      // The views get a row of their own under the bar's buttons, and scroll sideways to Settings.
      const badge = await page.getByTestId('mixing-console-badge').boundingBox()
      const tabs = await page
        .getByRole('tablist', { name: 'Mixing views' })
        .boundingBox()
      if (!badge || !tabs) throw new Error('the bar has no size')
      expect(tabs.y).toBeGreaterThanOrEqual(badge.y + badge.height)
      await page.getByTestId('mixing-view-settings').click()
      await expect(page).toHaveURL(/view=settings/)
      await expect(page.getByTestId('mixing-view-settings')).toBeInViewport()
      // Settings is master-detail on a phone: the rail first, a section with a way back.
      const devicesRow = page.getByTestId('mixing-setup-section-devices')
      expect((await devicesRow.boundingBox())?.height).toBeGreaterThanOrEqual(
        44,
      )
      await devicesRow.click()
      await expect(page.getByTestId('mixing-setup-devices')).toBeVisible()
      await page.getByTestId('mixing-setup-back').click()
      await expect(devicesRow).toBeVisible()

      // Mixing settings are as easy to tap: the strip sizes and each pane's switch.
      await page.goto('/settings/mixing/layout')
      const compact = page
        .getByTestId('mixing-strip-size')
        .getByRole('button', { name: 'Compact' })
      expect((await compact.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      const paneSwitch = page.getByTestId('mixing-setting-pane-mixer-agent')
      const was = await paneSwitch.getAttribute('aria-checked')
      // Away from the app's tab bar at the bottom of the screen.
      await paneSwitch.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const knob = await paneSwitch.boundingBox()
      if (!knob) throw new Error('the pane switch has no size')
      expect(knob.height).toBeLessThan(44)
      // A tap just above the small switch, inside its 44px hit area, still flips it.
      const center = knob.x + knob.width / 2
      await page.mouse.click(center, knob.y - (44 - knob.height) / 2 + 3)
      await expect(paneSwitch).not.toHaveAttribute('aria-checked', was ?? '')
      await page.mouse.click(
        center,
        knob.y + knob.height + (44 - knob.height) / 2 - 3,
      )
      await expect(paneSwitch).toHaveAttribute('aria-checked', was ?? '')
      await page.goto('/mixing?view=mixer')

      // A pane is a tab under the bar; picking a view shows the view again.
      const tab = page.getByTestId('workspace-tab-browser')
      expect((await tab.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await tab.click()
      await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
      await expect(page.getByTestId('mixing-desk')).toHaveCount(0)
      await page.getByTestId('mixing-view-mixer').click()
      await expect(page.getByTestId('mixing-desk')).toBeVisible()
      await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
    })
  })
})
