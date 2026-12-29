import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixerSettings } from './helpers/open-mixer-settings'
import {
  holdPageUpAtNextPress,
  loggedTaps,
  logTaps,
  pressMouse,
} from './helpers/timed-taps'

/**
 * What X AIR Edit does that the Mixing workspace gained in CH-336, against an
 * XR18 emulator over UDP: the gate's and compressor's presets and the EQ's
 * Reset (one change, one Undo, and their MCP tool), a bus EQ band's six
 * types, and the Preferences X AIR Edit's Setup has (analyser decay, MIDI
 * ports, the sample rate behind a confirmation).
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator

/** An effect slot's type and settings as the console holds them (scene tokens). */
const fxType = (slot: number) => emulator.mixer.scene.get(`/fx/${slot}`)?.[0]
const fxPar = (slot: number, index: number) =>
  emulator.mixer.scene.get(`/fx/${slot}/par`)?.[index - 1]

/** What the emulator holds at an address, as it answers a query (an enum's index, a float 0-1). */
async function onConsole(address: string) {
  return (await emulator.mixer.request(address)).args[0]
}

/** A console-wide value as Church Hub reads it (the -prefs tree has no echo on the emulator). */
async function consoleParam(request: APIRequestContext, address: string) {
  const section = address.slice(1, address.lastIndexOf('/'))
  const res = await request.get(
    `/api/mixing/params?target=console&section=${encodeURIComponent(section)}`,
  )
  expect(res.status()).toBe(200)
  const params = (await res.json()).data as {
    address: string
    value: unknown
  }[]
  return params.find((p) => p.address === address)?.value
}

/** The newest logged change's group, to undo it as the Changes pane does. */
async function lastGroup(request: APIRequestContext): Promise<string> {
  const res = await request.get('/api/mixing/changes?limit=1')
  expect(res.status()).toBe(200)
  return (await res.json()).data.changes[0].groupId
}

/** A console snapshot slot's recall scope, as Church Hub reads it from the console. */
async function scopeOf(request: APIRequestContext, slot: number) {
  const res = await request.get('/api/mixing/console-snapshots')
  expect(res.status()).toBe(200)
  const slots = (await res.json()).data.slots as {
    slot: number
    scope: string
  }[]
  return slots.find((s) => s.slot === slot)?.scope
}

async function openStrip(page: Page, strip: string, target: string) {
  await page.goto('/mixing?view=mixer')
  await page.getByTestId('mixing-strip-tab-all').click()
  await page.getByTestId(`mixing-strip-${strip}-select`).click()
  const detail = page.getByTestId('mixing-detail')
  await expect(detail).toHaveAttribute('data-target', target)
  return detail
}

test.describe('Mixing: X AIR Edit parity on an X Air', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    // Channel 3 inserts effect 1 (Fx1A), as the console has it when connected.
    emulator.mixer.send('/ch/03/insert/on', 1)
    emulator.mixer.send('/ch/03/insert/fxslot', 1)
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test("a gate preset writes X AIR Edit's values as one change, and one Undo puts the gate back", async ({
    page,
    request,
  }) => {
    const detail = await openStrip(page, 'ch/01', 'channel:1')
    const gate = detail.getByTestId('mixing-device-gate')
    const thrBefore = await onConsole('/ch/01/gate/thr')

    await gate.getByTestId('mixing-device-gate-more').click()
    await page.getByTestId('mixing-device-gate-preset-kick').click()
    // X AIR Edit's Kick: Gate mode, threshold -32.5 dB, a 12 dB/oct key filter at 101 Hz.
    await expect.poll(() => onConsole('/ch/01/gate/mode')).toBe(3)
    await expect
      .poll(async () => Number(await onConsole('/ch/01/gate/thr')))
      .toBeCloseTo(0.59375, 3)
    await expect.poll(() => onConsole('/ch/01/gate/filter/type')).toBe(3)
    // One line, opened to see each value.
    await setMixingPane(page, 'changes', true)
    const line = page
      .getByTestId('mixing-pane-changes')
      .getByTestId('mixing-change-group')
      .first()
    await expect(line).toContainText('10 changes on Ch 1')
    await line.getByTestId('mixing-change-group-toggle').click()
    await expect(line).toContainText('-32.5')

    const undo = await request.post(
      `/api/mixing/changes/groups/${await lastGroup(request)}/undo`,
    )
    expect(undo.status()).toBe(200)
    await expect
      .poll(async () => Number(await onConsole('/ch/01/gate/thr')))
      .toBeCloseTo(Number(thrBefore), 3)
  })

  test('the EQ Reset flattens every band at its starting frequency', async ({
    page,
  }) => {
    emulator.mixer.send('/ch/02/eq/2/g', 0.8)
    emulator.mixer.send('/ch/02/eq/4/type', 0)
    const detail = await openStrip(page, 'ch/02', 'channel:2')
    const eq = detail.getByTestId('mixing-device-eq')
    await eq.getByTestId('mixing-device-eq-more').click()
    await page.getByTestId('mixing-device-eq-preset-reset').click()
    await expect
      .poll(async () => Number(await onConsole('/ch/02/eq/2/g')))
      .toBeCloseTo(0.5, 3)
    await expect.poll(() => onConsole('/ch/02/eq/4/type')).toBe(4)
    await expect
      .poll(async () => Number(await onConsole('/ch/02/eq/1/f')))
      .toBeCloseTo(0.265, 2)
  })

  test("a bus EQ band offers the X Air's six types, not the X32's crossovers", async ({
    page,
  }) => {
    const detail = await openStrip(page, 'bus/1', 'bus:1')
    const type = detail.getByTestId('mixing-detail-bus:1-eq-1-type')
    await expect(type).toBeVisible()
    await expect(type.locator('option')).toHaveCount(6)
    await expect(type.locator('option[value="LR24"]')).toHaveCount(0)
  })

  test('mixing_strip_preset, the MCP twin, puts a compressor preset on a bus', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/tools/mixing_strip_preset', {
      data: { target: 'bus:2', preset: 'dyn:vocal', reason: 'e2e' },
    })
    expect(res.status()).toBe(200)
    // Vocal: threshold -25.5 dB (of -60..0), ratio 3:1 (index 5).
    await expect
      .poll(async () => Number(await onConsole('/bus/2/dyn/thr')))
      .toBeCloseTo(0.575, 3)
    await expect.poll(() => onConsole('/bus/2/dyn/ratio')).toBe(5)

    const unknown = await request.post(
      '/api/mixing/tools/mixing_strip_preset',
      { data: { target: 'bus:2', preset: 'dyn:organ' } },
    )
    expect(unknown.status()).toBe(400)
  })

  test("Preferences: the analyser's decay, the MIDI ports, and the sample rate only once confirmed", async ({
    page,
    request,
  }) => {
    await openMixerSettings(page)
    const decay = page.getByTestId('mixing-detail-console---prefs-rta-decay')
    await expect(decay).toBeVisible({ timeout: 15_000 })

    const midi = page.getByTestId('mixing-preferences-midi')
    await midi.getByRole('button', { name: /USB in/ }).click()
    await expect.poll(() => consoleParam(request, '/-prefs/midiconfig')).toBe(8)

    const rate = page.getByTestId('mixing-console--prefs-clockrate')
    await rate.selectOption('44K1')
    const dialog = page.getByTestId('mixing-preferences-confirm')
    await expect(dialog).toContainText('Change the sample rate?')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(rate).toHaveValue('48K')
    expect(await consoleParam(request, '/-prefs/clockrate')).toBe('48K')

    await rate.selectOption('44K1')
    await dialog.getByRole('button', { name: 'Change' }).click()
    await expect
      .poll(() => consoleParam(request, '/-prefs/clockrate'))
      .toBe('44K1')
  })

  test('the effect editor: units, sides, band locks, the tap, starting values, and the insert panel', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?strips=effects')

    // A setting with no unit shows none (Size was "60 %").
    const slot1 = page.getByTestId('mixing-fx-slot-1')
    await expect(page.getByTestId('mixing-detail-fx:1-type')).toHaveValue(
      'HALL',
    )
    await expect(
      slot1.getByRole('slider', { name: 'Size', exact: true }),
    ).toHaveAttribute('aria-valuetext', /^[\d.]+$/)
    // A double-click puts back the effect's own starting value: Pre Delay 20 ms.
    const fx1 = await request.get('/api/mixing/params?target=fx:1')
    const preDelay = (
      (await fx1.json()).data as {
        param: string
        defaultValue?: number
      }[]
    ).find((info) => info.param === 'par/01')
    expect(preDelay?.defaultValue).toBe(20)

    // A dual effect's two sides, told apart.
    await page.getByTestId('mixing-detail-fx:3-type').selectOption('ENH2')
    await expect.poll(() => fxType(3)).toBe('ENH2')
    const slot3 = page.getByTestId('mixing-fx-slot-3')
    await expect(
      slot3.getByRole('slider', { name: 'Out Gain A', exact: true }),
    ).toBeVisible()
    await expect(
      slot3.getByRole('slider', { name: 'Out Gain B', exact: true }),
    ).toBeVisible()

    // A combinator band's lock is a switch, by band.
    await page.getByTestId('mixing-detail-fx:4-type').selectOption('CMB')
    await expect.poll(() => fxType(4)).toBe('CMB')
    const lock = page
      .getByTestId('mixing-fx-slot-4')
      .getByRole('button', { name: 'Bd Lock 1', exact: true })
    await expect(lock).toHaveAttribute('aria-pressed', 'false')
    await lock.click()
    await expect.poll(async () => Number(fxPar(4, 16))).toBe(1)

    // A delay's Time, tapped in: the taps' own pace, whatever pace this computer gives them, though the page is
    // held up as the last one comes.
    await page.getByTestId('mixing-detail-fx:2-type').selectOption('DLY')
    await expect.poll(() => fxType(2)).toBe('DLY')
    await logTaps(page, 'mixing-fx-tap-2')
    await page.getByTestId('mixing-fx-tap-2').hover()
    await pressMouse(page)
    await page.waitForTimeout(400)
    await pressMouse(page)
    await page.waitForTimeout(400)
    await holdPageUpAtNextPress(page, 500)
    await pressMouse(page)
    await expect.poll(async () => (await loggedTaps(page)).length).toBe(3)
    const taps = await loggedTaps(page)
    expect(taps[2]!.handledAt - taps[2]!.pressedAt).toBeGreaterThan(400)
    const beat = (taps[2]!.pressedAt - taps[0]!.pressedAt) / 2
    // The console keeps a time on its own steps: within 2 %.
    await expect
      .poll(() => Math.abs(Number(fxPar(2, 2)) / beat - 1))
      .toBeLessThan(0.02)

    // The insert panel edits the inserted effect as the rack does: every setting.
    const detail = await openStrip(page, 'ch/03', 'channel:3')
    const insert = detail.getByTestId('mixing-device-insert')
    await expect(insert.getByTestId('mixing-fx-rack-1')).toBeVisible()
    await expect(
      insert.getByRole('slider', { name: 'Mod Speed', exact: true }),
    ).toBeVisible()
  })

  test("a console snapshot's recall scope, from its menu and by its MCP tools, with Undo", async ({
    page,
    request,
  }) => {
    const saved = await request.post(
      '/api/mixing/tools/console_snapshot_save',
      {
        data: { slot: 7, name: 'Sunday', confirmed: true },
      },
    )
    expect(saved.status(), await saved.text()).toBe(200)

    await page.goto('/mixing?dialog=snapshots')
    await page.getByTestId('mixing-console-snapshot-7-menu').click()
    await page.getByTestId('mixing-console-snapshot-7-scope').click()
    const dialog = page.getByTestId('mixing-console-snapshot-scope-dialog')
    // Keep the main LR (section 32) and every DCA safe.
    await dialog.getByTestId('mixing-snapshot-scope-31').click()
    for (const dca of [32, 33, 34, 35]) {
      await dialog.getByTestId(`mixing-snapshot-scope-${dca}`).click()
    }
    await dialog.getByRole('button', { name: 'Save scope' }).click()
    const expected = `${'+'.repeat(31)}-----${'+'.repeat(23)}`
    await expect.poll(() => scopeOf(request, 7)).toBe(expected)
    await expect(page.getByTestId('mixing-console-snapshot-7')).toContainText(
      'Keeps 5 sections as they are',
    )

    // One Undo puts the scope back.
    const undo = await request.post(
      `/api/mixing/changes/groups/${await lastGroup(request)}/undo`,
    )
    expect(undo.status()).toBe(200)
    await expect.poll(() => scopeOf(request, 7)).not.toBe(expected)

    // The same by MCP: rename (logged) and scope, then list.
    const renamed = await request.post(
      '/api/mixing/tools/console_snapshot_rename',
      { data: { slot: 7, name: 'Sunday AM' } },
    )
    expect(renamed.status()).toBe(200)
    const scoped = await request.post(
      '/api/mixing/tools/console_snapshot_scope',
      { data: { slot: 7, scope: expected } },
    )
    expect(scoped.status()).toBe(200)
    const listed = await request.post(
      '/api/mixing/tools/console_snapshots_list',
      {
        data: {},
      },
    )
    const slots = (await listed.json()).data.slots as {
      slot: number
      name: string
      scope: string
    }[]
    expect(slots.find((s) => s.slot === 7)).toMatchObject({
      name: 'Sunday AM',
      scope: expected,
    })
    const bad = await request.post('/api/mixing/tools/console_snapshot_scope', {
      data: { slot: 7, scope: '+-+' },
    })
    expect(bad.status()).toBe(400)
  })

  test("Copy and Paste: one strip's chosen sections onto another, as one change", async ({
    page,
    request,
  }) => {
    const gate = await request.post('/api/mixing/tools/mixing_gate', {
      data: { target: 'channel:5', thr: -30, on: true },
    })
    expect(gate.status()).toBe(200)
    const eqBefore = await onConsole('/ch/06/eq/1/g')

    const detail = await openStrip(page, 'ch/05', 'channel:5')
    await page.getByTestId('mixing-copy').click()
    // The copy lives in the page, as in X AIR Edit: the next strip is chosen without a reload.
    await page.getByTestId('mixing-strip-ch/06-select').click()
    await expect(detail).toHaveAttribute('data-target', 'channel:6')
    await page.getByTestId('mixing-paste').click()
    const dialog = page.getByTestId('mixing-paste-strip-dialog')
    for (const section of ['config', 'input', 'eq', 'comp', 'sends']) {
      await dialog.getByTestId(`mixing-paste-section-${section}`).uncheck()
    }
    await dialog.getByRole('button', { name: 'Paste' }).click()
    await expect
      .poll(async () => Number(await onConsole('/ch/06/gate/thr')))
      .toBeCloseTo(Number(await onConsole('/ch/05/gate/thr')), 3)
    // Only the gate: the EQ stays as it was.
    expect(await onConsole('/ch/06/eq/1/g')).toBe(eqBefore)
  })

  test("DCA Spill shows only a DCA's strips", async ({ page, request }) => {
    const res = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          {
            target: { kind: 'channel', number: 7 },
            param: 'grp/dca',
            value: 2,
          },
        ],
      },
    })
    expect(res.status()).toBe(200)
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-meter-ch/01')).toBeAttached()
    await page.getByTestId('mixing-dca-spill-2').click()
    await expect(page.getByTestId('mixing-meter-ch/07')).toBeAttached()
    await expect(page.getByTestId('mixing-meter-ch/01')).toHaveCount(0)
    await page.getByTestId('mixing-dca-spill-2').click()
    await expect(page.getByTestId('mixing-meter-ch/01')).toBeAttached()
  })

  test("Initialise asks for the mixer's name, keeps a backup first, and one Undo brings the mix back", async ({
    page,
    request,
  }) => {
    // A change made through Church Hub, as the console echoes any other.
    const put = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          {
            target: { kind: 'channel', number: 12 },
            param: 'grp/dca',
            value: 4,
          },
        ],
      },
    })
    expect(put.status()).toBe(200)
    await expect.poll(() => onConsole('/ch/12/grp/dca')).toBe(4)
    const wrong = await request.post('/api/mixing/console-initialise', {
      data: { confirmName: 'Not it' },
    })
    expect(wrong.status()).toBe(400)

    await openMixerSettings(page)
    await page.getByTestId('mixing-preferences-initialise').click()
    const dialog = page.getByTestId('mixing-preferences-initialise-dialog')
    const confirm = dialog.getByRole('button', { name: 'Initialise' })
    await expect(confirm).toBeDisabled()
    await dialog
      .getByTestId('mixing-preferences-initialise-name')
      .fill('XR18-EMULATOR')
    await expect(confirm).toBeEnabled()
    const answered = page.waitForResponse('**/api/mixing/console-initialise')
    await confirm.click()
    const body = await (await answered).json()
    expect(body.data.backupId).toBeGreaterThan(0)
    // The console is back at its factory mix: Ch 12 is in no DCA.
    expect(await onConsole('/ch/12/grp/dca')).toBe(0)

    await page.getByRole('button', { name: 'Undo', exact: true }).last().click()
    await expect.poll(() => onConsole('/ch/12/grp/dca')).toBe(4)
  })

  test("an XR16's USB recorder: its transport writes the console's state", async ({
    page,
    request,
  }) => {
    const xr16 = await startXr18Emulator({
      ip: '127.0.0.1',
      port: 0,
      model: 'XR16',
    })
    try {
      const res = await request.post('/api/mixing/connect', {
        data: { kind: 'xair', host: '127.0.0.1', port: xr16.port },
      })
      expect(res.status()).toBe(200)
      await page.goto('/mixing?view=recordings')
      const recorder = page.getByTestId('mixing-usb-recorder')
      await expect(recorder).toBeVisible({ timeout: 15_000 })
      await recorder.getByTestId('mixing-usb-recorder-record').click()
      await expect
        .poll(() => consoleParam(request, '/-stat/tape/state'))
        .toBe('REC')
    } finally {
      await request.post('/api/mixing/connect', {
        data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
      })
      await xr16.close()
    }
  })
})
