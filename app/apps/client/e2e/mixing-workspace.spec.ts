import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The Mixing workspace (docs/design/mixing.md) against the practice mixer:
 * the control bar and its views, panes remembered per view, one selection
 * every pane follows, the shared value control (a drag is one change), undo
 * and redo, Setup › Consoles, and the phone layout.
 */

const LEAD_VOX = { kind: 'channel', number: 13 } as const

interface LoggedChange {
  id: number
  change: { target: unknown; param: string; value: unknown }
  before: unknown
  after: unknown
}

async function usePracticeMixer(request: APIRequestContext) {
  const res = await request.post('/api/mixing/connect', {
    data: { kind: 'practice' },
  })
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
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('the control bar switches views by click, number keys and Tab, and each view keeps its panes', async ({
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
    await expect(page.getByTestId('mixing-view-service')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    // The Service view opens with the browser; the Mixer view with the Detail pane.
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-detail')).toHaveCount(0)

    await blur(page)
    await page.keyboard.press('2')
    await expect(page).toHaveURL(/view=mixer/)
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)

    // Shown here, the browser stays in the Mixer view after a reload.
    await page.getByTestId('mixing-pane-toggle-browser').click()
    await expect(
      page.getByTestId('mixing-pane-toggle-browser'),
    ).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Alt+KeyB')
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)

    // Tab swaps Service and Mixer while nothing has focus.
    await blur(page)
    await page.keyboard.press('Tab')
    await expect(page).not.toHaveURL(/view=/)
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await page
      .getByTestId('mixing-pane-browser')
      .getByRole('button', { name: 'Close Browser' })
      .click()
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)

    await page.getByTestId('mixing-view-timeline').click()
    await expect(page.getByTestId('mixing-changes')).toBeVisible()
    await page.keyboard.press('4')
    await expect(page.getByTestId('mixing-room-empty')).toContainText(
      'Room tools come next',
    )
    await page.keyboard.press('5')
    await expect(page.getByTestId('mixing-stream-empty')).toBeVisible()
    await page.keyboard.press('6')
    await expect(page.getByTestId('mixing-saved-consoles')).toBeVisible()

    // The info line can be hidden, and stays hidden.
    await expect(page.getByTestId('mixing-info-line')).toBeVisible()
    await page.getByTestId('mixing-pane-toggle-info').click()
    await expect(page.getByTestId('mixing-info-line')).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('mixing-control-bar')).toBeVisible()
    await expect(page.getByTestId('mixing-info-line')).toHaveCount(0)
  })

  test('one selection: the strip, the Detail pane, the info line and the Timeline follow it', async ({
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
    await expect(page.getByTestId('mixing-info-line')).toContainText(
      'Lead Vox is selected',
    )

    // The info line explains the control under the pointer.
    await page.getByTestId('mixing-strip-ch/13-fader').hover()
    await expect(page.getByTestId('mixing-info-line')).toContainText(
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

    // The Timeline highlights the selected strip's changes.
    const before = await leadVoxLevel(request)
    const lastId = await newestChangeId(request)
    await setLevel(request, before === -12 ? -14 : -12)
    try {
      await page.getByTestId('mixing-view-timeline').click()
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
      // In signal order: input, gate, EQ, compressor, insert, sends.
      const kinds = await detail
        .locator('section[data-testid^="mixing-device-"]')
        .evaluateAll((panels) =>
          panels.map((panel) => panel.getAttribute('data-testid')),
        )
      expect(kinds).toEqual([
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
        `Redo Lead Vox · Fader, back to ${dragged.toFixed(1)} dB (Ctrl+Shift+Z)`,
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
      // Under load the label may still be catching up: wait until it and the console agree.
      let shown = Number.NaN
      await expect
        .poll(async () => {
          shown = Number.parseFloat((await level.textContent()) ?? '')
          return (await leadVoxLevel(request)).toFixed(1) === shown.toFixed(1)
        })
        .toBe(true)
      expect(shown).toBeGreaterThan(-9)
      await expect
        .poll(async () =>
          (await changesSince(request, lastId)).map((change) => ({
            param: change.change.param,
            before: change.before,
            after: Number((change.after as number).toFixed(1)),
          })),
        )
        .toEqual([{ param: 'level', before: -10, after: shown }])
      await expect(page.getByTestId('mixing-redo')).toBeDisabled()
      await page.getByTestId('mixing-undo').click()
      await expect.poll(() => leadVoxLevel(request)).toBe(-10)
      await expect(page.getByTestId('mixing-redo')).toHaveAccessibleName(
        `Redo Lead Vox · Fader, back to ${shown.toFixed(1)} dB (Ctrl+Shift+Z)`,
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
      // Nor are the bands' frequency and gain held from automation.
      const locks = (await (await request.get('/api/mixing/locks')).json())
        .data as { key: string }[]
      expect(
        locks.map((lock) => lock.key).filter((key) => /eq\/\d/.test(key)),
      ).toEqual([])
    } finally {
      await request.post('/api/mixing/apply', {
        data: { changes: [{ target: LEAD_VOX, param: 'eq/on', value: eqOn }] },
      })
    }
  })

  test("a pane opened on a wide screen doesn't open on a phone, and a phone's sheet isn't kept", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    await page.getByTestId('mixing-pane-toggle-browser').click()
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()

    // On a phone nothing opens by itself: not the browser opened above, nor the wide screen's Detail pane.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(page.getByTestId('mixing-control-bar')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-detail')).toHaveCount(0)
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
    await page.getByTestId('mixing-pane-toggle-agent').click()
    await expect(page.getByTestId('mixing-pane-agent')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('mixing-control-bar')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-agent')).toHaveCount(0)

    // Back on the wide screen, the view is as it was left there.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-browser')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-agent')).toHaveCount(0)
    await page.getByTestId('mixing-pane-toggle-browser').click()
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
  })

  test('a strip in the Mixer view sets its pan with the same control, typed or dragged', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page
      .getByTestId('mixing-strip-size')
      .getByRole('button', { name: 'Standard' })
      .click()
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
    await page
      .getByTestId('mixing-strip-size')
      .getByRole('button', { name: 'Tall' })
      .click()
    await expect(page.getByTestId('mixing-strip-ch/13')).toHaveClass(
      /w-\[100px\]/,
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

  test('Setup › Consoles lists the practice mixer, renames it and forgets it', async ({
    page,
    request,
  }) => {
    try {
      await page.goto('/mixing?view=setup')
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
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    await expect(page.getByTestId('mixing-pane-detail')).toBeVisible()
    for (const size of ['Standard', 'Tall']) {
      await page
        .getByTestId('mixing-strip-size')
        .getByRole('button', { name: size })
        .click()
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

  test('on a phone the views are a list and a pane opens as a sheet', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing')
    // No pane opens by itself on a phone.
    await expect(page.getByTestId('mixing-pane-browser')).toHaveCount(0)
    await page.getByTestId('mixing-view-select').selectOption('mixer')
    await expect(page).toHaveURL(/view=mixer/)
    await expect(page.getByTestId('mixing-pane-detail')).toHaveCount(0)

    // The bar wraps instead of drawing its buttons over the console's name.
    const badge = await page.getByTestId('mixing-console-badge').boundingBox()
    const undoBox = await page.getByTestId('mixing-undo').boundingBox()
    const select = await page.getByTestId('mixing-view-select').boundingBox()
    if (!badge || !undoBox || !select) throw new Error('the bar has no size')
    expect(undoBox.y).toBeGreaterThanOrEqual(select.y + select.height)
    expect(badge.x + badge.width).toBeLessThanOrEqual(select.x)

    const toggle = page.getByTestId('mixing-pane-toggle-browser')
    const size = await toggle.boundingBox()
    expect(size?.height).toBeGreaterThanOrEqual(44)
    await toggle.click()
    const sheet = page.getByTestId('mixing-pane-browser')
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveCSS('position', 'fixed')
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  })
})
