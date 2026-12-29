import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { actionsMenuItem, selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import {
  closeMixingPane,
  mixingPane,
  openStrip,
  setMixingPane,
} from './helpers/mixing-panes'
import { mixingTab } from './helpers/mixing-tabs'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import enMixing from '../src/i18n/locales/en/mixing.json' with { type: 'json' }
import roMixing from '../src/i18n/locales/ro/mixing.json' with { type: 'json' }

/**
 * The Mixing workspace (docs/design/mixing.md) against the practice mixer:
 * the control bar and the keys of its tabs, one selection every pane follows,
 * the shared value control (a drag is one change), undo and redo, the strips'
 * size, and the phone layout. What opens around the faders is in
 * mixing-workspace-layout.spec.ts, the tabs in mixing-tabs.spec.ts.
 */

const LEAD_VOX = { kind: 'channel', number: 13 } as const
/** The shortcut's modifier as the app shows it on this computer. */
const MOD = process.platform === 'darwin' ? 'Cmd' : 'Ctrl'

/** How many pixels of a line its end hides. */
const cutOff = (line: Locator) =>
  line.evaluate((el) => el.scrollWidth - el.clientWidth)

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

  test('the number keys open the tabs, Tab moves the focus as everywhere, and the bar names the mixer and who hears it', async ({
    page,
  }) => {
    await page.goto('/mixing')
    const badge = page.getByTestId('mixing-console-badge')
    await expect(badge).toContainText('Practice mixer')
    await expect(badge).toContainText('demo')
    await expect(page.getByTestId('mixer-heard')).toHaveText(
      'For practice, not heard',
    )

    for (const [key, view, shows] of [
      ['2', 'agents', 'mixing-view-panel-agents'],
      ['3', 'recordings', 'mixing-recordings'],
      ['4', 'rooms', 'mixing-rooms'],
    ] as const) {
      await blur(page)
      await page.keyboard.press(key)
      await expect(page).toHaveURL(new RegExp(`view=${view}`))
      await expect(page.getByTestId(shows)).toBeVisible()
    }
    await blur(page)
    await page.keyboard.press('Tab')
    await expect(page).toHaveURL(/view=rooms/)
    await blur(page)
    await page.keyboard.press('1')
    await expect(page).not.toHaveURL(/view=/)
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
  })

  test('the strip size chosen in Settings › Mixing is the one the faders have', async ({
    page,
  }) => {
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
      const strip = page.getByTestId('mixing-strip-ch/01')
      const boxOf = async () => {
        const box = await strip.boundingBox()
        if (!box) throw new Error('the strip has no size')
        return box
      }
      const before = await boxOf()
      expect(size.height - (before.y + before.height)).toBeLessThanOrEqual(24)
      await expect(page.getByTestId('mixing-copy')).toBeDisabled()
      await openStrip(page, 'ch/01')
      await closeMixingPane(page, 'detail')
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
    await setMixingPane(page, 'changes', true)
    const leadVox = page.getByTestId('mixing-strip-ch/13')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(leadVox).toHaveAttribute('data-selected', 'true')
    await expect(
      page
        .getByTestId('mixing-pane-detail')
        .getByRole('heading', { name: 'Lead Vox' }),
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
      // In signal order: input, gate, EQ, compressor, insert, sends; its setup last.
      const kinds = () =>
        detail
          .locator('section[data-testid^="mixing-device-"]')
          .evaluateAll((panels) =>
            panels.map((panel) => panel.getAttribute('data-testid')),
          )
      await expect
        .poll(kinds)
        .toEqual([
          'mixing-device-input',
          'mixing-device-gate',
          'mixing-device-eq',
          'mixing-device-dyn',
          'mixing-device-insert',
          'mixing-device-sends',
          'mixing-device-setup',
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
    await setMixingPane(page, 'changes', true)
    const changes = page.getByTestId('mixing-pane-changes')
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

  test("a pane left open on a wide screen isn't open on a phone, and the phone's sheet isn't kept", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/mixing?view=mixer')
    await openStrip(page, 'ch/13')
    await setMixingPane(page, 'changes', true)

    // On a phone the faders come first; the agent opens as a sheet over them.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(
      page.locator('aside[data-testid^="mixing-pane-"]'),
    ).toHaveCount(0)
    await page.getByTestId('mixing-bar-pane-agent').click()
    await expect(mixingPane(page, 'agent')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('mixing-desk')).toBeVisible()
    await expect(
      page.locator('aside[data-testid^="mixing-pane-"]'),
    ).toHaveCount(0)

    // Back on the wide screen, the panes are as they were left there.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(mixingPane(page, 'detail')).toBeVisible()
    await expect(mixingPane(page, 'changes')).toBeVisible()
    await expect(mixingPane(page, 'agent')).toHaveCount(0)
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
      // Its name opens its sound, in a sheet: closed, the channel stays chosen.
      const choose = async (strip: string) => {
        await page.getByTestId(`mixing-strip-${strip}-select`).tap()
        await closeMixingPane(page, 'detail')
      }
      await choose('ch/01')
      const copy = await actionsMenuItem(
        page,
        'mixing-actions-menu',
        'mixing-menu-copy',
      )
      await expect(copy).toContainText('Copy')
      expect((await copy.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await copy.tap()
      for (const number of [2, 3]) {
        await choose(`ch/0${number}`)
        await selectAction(page, 'mixing-actions-menu', 'mixing-menu-paste')
        await page
          .getByTestId('mixing-paste-strip-dialog')
          .getByRole('button', { name: 'Paste' })
          .tap()
        await expect.poll(() => eqOn(number)).toBe(false)
      }
    })

    test('on a phone the tabs are under the top bar, strips are compact, and the settings are easy to tap', async ({
      page,
    }) => {
      await page.goto('/mixing')
      // Nothing opens over the faders by itself.
      await expect(
        page.locator('aside[data-testid^="mixing-pane-"]'),
      ).toHaveCount(0)
      const mixer = mixingTab(page, 'mixer')
      await expect(mixer).toHaveAttribute('aria-selected', 'true')
      // Whatever size was chosen on a computer, a phone shows compact strips.
      await expect(page.getByTestId('mixing-desk')).toHaveAttribute(
        'data-strip-size',
        'compact',
      )
      const badge = await page.getByTestId('mixing-console-badge').boundingBox()
      const tabs = await mixer.boundingBox()
      if (!badge || !tabs) throw new Error('the bar has no size')
      expect(tabs.y).toBeGreaterThanOrEqual(badge.y + badge.height)
      // Which mixer is open and who hears it, both to be read whole, whichever it is.
      // The virtual one last: Mixer opens on the one left open.
      for (const which of ['', '?mixer=virtual']) {
        for (const language of ['en', 'ro'] as const) {
          await setAppLanguage(page, language)
          await page.goto(`/mixing${which}`)
          await expect(page.getByTestId('page-title')).toHaveText(
            which ? /virtual/i : 'Practice mixer',
          )
          for (const id of ['page-title', 'mixer-heard']) {
            expect(
              await cutOff(page.getByTestId(id)),
              `${id} ${language} ${which}`,
            ).toBeLessThanOrEqual(0)
          }
        }
      }
      // Whatever that line can say is read whole, on a narrow phone too.
      const says = page.getByTestId('mixer-heard')
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 844 })
        for (const { mixers } of [enMixing, roMixing]) {
          for (const text of Object.values(mixers.heard)) {
            await says.evaluate((el, text) => {
              el.textContent = text
            }, text)
            expect(await cutOff(says), `${width}: ${text}`).toBeLessThanOrEqual(
              0,
            )
          }
        }
      }
      // The last tab is a scroll away at most.
      await mixingTab(page, 'rooms').tap()
      await expect(mixingTab(page, 'rooms')).toBeInViewport()

      // Its settings are in the ⋮ menu: their list, then a page with a way back.
      await page.getByTestId('mixing-actions-menu').click()
      await page.getByTestId('mixing-open-settings').click()
      const devicesRow = page.getByTestId('settings-overview-devices')
      expect((await devicesRow.boundingBox())?.height).toBeGreaterThanOrEqual(
        44,
      )
      await devicesRow.click()
      await expect(page.getByTestId('mixing-settings-devices')).toBeVisible()
      await page.getByTestId('settings-back').click()
      await expect(devicesRow).toBeVisible()

      await page.goto('/settings/mixing/layout')
      const compact = page
        .getByTestId('mixing-strip-size')
        .getByRole('button', { name: 'Compact' })
      expect((await compact.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    })
  })
})
