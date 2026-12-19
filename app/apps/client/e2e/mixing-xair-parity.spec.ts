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

async function openStrip(page: Page, strip: string, target: string) {
  await page.goto('/mixing?view=mixer')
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
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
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
    await expect(page.getByTestId('mixing-pane-changes')).toContainText('-32.5')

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
    await page.goto('/mixing?view=console&part=preferences')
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
    await page.goto('/mixing?view=console&part=effects')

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

    // A delay's Time, tapped in: three taps 400 ms apart.
    await page.getByTestId('mixing-detail-fx:2-type').selectOption('DLY')
    await expect.poll(() => fxType(2)).toBe('DLY')
    const tap = page.getByTestId('mixing-fx-tap-2')
    for (let i = 0; i < 3; i++) {
      await tap.click()
      await page.waitForTimeout(400)
    }
    await expect.poll(async () => Number(fxPar(2, 2))).toBeGreaterThan(300)
    expect(Number(fxPar(2, 2))).toBeLessThan(600)

    // The insert panel edits the inserted effect as the rack does: every setting.
    const detail = await openStrip(page, 'ch/03', 'channel:3')
    const insert = detail.getByTestId('mixing-device-insert')
    await expect(insert.getByTestId('mixing-fx-rack-1')).toBeVisible()
    await expect(
      insert.getByRole('slider', { name: 'Mod Speed', exact: true }),
    ).toBeVisible()
  })
})
