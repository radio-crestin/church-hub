import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'

/**
 * The console's effects, under Mixer's Effects strips, on an XR18 (the UDP emulator): each slot's effect
 * changed from its list, a setting turned by name and unit, a choice picked,
 * a graphic EQ's band moved on its fader, and where a slot is heard (the
 * strip that inserts it), each landing on the console.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator
/** When the console took Church Hub's own choice of Mode M. */
let choseModeAt = 0

/** The slot's effect and its settings as the console holds them (scene tokens). */
const fxType = (slot: number) => emulator.mixer.scene.get(`/fx/${slot}`)?.[0]
const fxPar = (slot: number, index: number) =>
  emulator.mixer.scene.get(`/fx/${slot}/par`)?.[index - 1]

test.describe('Mixer: the console’s effects', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/03/config/name', 'Piano')
    // Piano inserts effect 1 (Fx1A).
    emulator.mixer.send('/ch/03/insert/on', 1)
    emulator.mixer.send('/ch/03/insert/fxslot', 1)
    // The console's own moves are logged only while someone watches (CH-259).
    // From before it connects: what is found changed when watching begins
    // would mix with the moves made here.
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-fx', seconds: 600 },
    })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-fx', seconds: 0 },
    })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('changes an effect, a setting and a choice on the console', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?strips=effects')
    const slot1 = page.getByTestId('mixing-fx-slot-1')
    await expect(slot1).toContainText('Inserted on Piano')
    const type1 = page.getByTestId('mixing-detail-fx:1-type')
    await expect(type1).toHaveValue('HALL')
    await expect(
      slot1.getByRole('slider', { name: 'Pre Delay', exact: true }),
    ).toBeVisible()

    // Another effect: its own settings, by name.
    await type1.selectOption('PLAT')
    await expect.poll(() => fxType(1)).toBe('PLAT')
    await expect(slot1.getByTestId('mixing-detail-fx:1-par-02')).toBeVisible()
    const decay = slot1.getByRole('slider', { name: 'Decay', exact: true })
    await expect(decay).toBeVisible()

    // A setting moved by the keyboard lands on the console in its units,
    // from the value the new effect loaded with (the knob shows it first).
    const before = fxPar(1, 2)
    await expect
      .poll(async () => Number(await decay.getAttribute('aria-valuenow')))
      .toBeCloseTo(Number(before), 1)
    await decay.focus()
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
    await expect.poll(() => fxPar(1, 2)).not.toBe(before)
    expect(Number(fxPar(1, 2))).toBeGreaterThan(Number(before))

    // A choice is picked by its word and written as the console takes it.
    const type3 = page.getByTestId('mixing-detail-fx:3-type')
    await type3.selectOption('DLY')
    await expect.poll(() => fxType(3)).toBe('DLY')
    // Once the slot reads back as a delay, its Mode is a list.
    const mode = page.locator('select[data-testid="mixing-detail-fx:3-par-03"]')
    await expect(mode).toHaveValue('X')
    await mode.selectOption('M')
    await expect.poll(() => fxPar(3, 3)).toBe('M')
    choseModeAt = Date.now()
    await expect(mode).toHaveValue('M')

    // Changes names it as the delay does, in its words: Mode, X → M.
    await setMixingPane(page, 'changes', true)
    const changes = page.getByTestId('mixing-pane-changes')
    await expect(changes).toContainText('Mode')
    await expect(changes).toContainText('X → M')
    // An effect's type by its name, as its list says it, not the console's code.
    await expect(changes).toContainText('Hall Reverb → Plate Reverb')
    // The settings the new effect reset are counted on its change, not listed.
    await expect(changes).toContainText(
      /Hall Reverb → Plate Reverb · \d+ settings reset/,
    )
  })

  test("logs a choice another app makes on the console in the effect's words", async ({
    page,
  }) => {
    const otherApp = new OscClient('127.0.0.1', emulator.port)
    await otherApp.bind()
    try {
      await setAppLanguage(page, 'en')
      await page.goto('/mixing?strips=effects')
      await setMixingPane(page, 'changes', true)
      const mode = page.locator(
        'select[data-testid="mixing-detail-fx:3-par-03"]',
      )
      await expect(mode).toHaveValue('M')
      // For a second after Church Hub's own write of M, what the console
      // reports of it is that write's echo (OwnWrites).
      await expect
        .poll(() => Date.now() - choseModeAt, { intervals: [100] })
        .toBeGreaterThan(2_000)
      // X AIR Edit picks the delay's first mode, ST, by its index.
      otherApp.send('/fx/3/par/03', 0)
      await expect(
        page
          .getByTestId('mixing-pane-changes')
          .getByTestId('mixing-change-group')
          .first(),
      ).toContainText('Mode M → ST')
      await expect(mode).toHaveValue('ST')
    } finally {
      otherApp.close()
    }
  })

  test("moves a graphic EQ's band on its fader", async ({ page }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?strips=effects')
    const type2 = page.getByTestId('mixing-detail-fx:2-type')
    await type2.selectOption('GEQ')
    await expect.poll(() => fxType(2)).toBe('GEQ')

    // The 1 kHz band is the 18th; each arrow is half a dB.
    const band = page.getByTestId('mixing-detail-fx:2-par-18')
    await expect(band).toHaveAttribute('aria-orientation', 'vertical')
    await expect(band).toHaveAttribute('aria-label', '1k band')
    await band.focus()
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp')
    await expect.poll(() => Number(fxPar(2, 18))).toBe(3)
    await expect(band).toHaveAttribute('aria-valuenow', '3')
  })

  test('on a phone and a tablet Main stays beside the strips, and no effect lies over their buttons', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    for (const size of [
      { width: 390, height: 844 },
      { width: 820, height: 1180 },
    ]) {
      await page.setViewportSize(size)
      await page.goto('/mixing?strips=effects')
      const main = page.getByTestId('mixing-strip-lr')
      await expect(main).toBeInViewport({ ratio: 0.99 })
      const mute = await main
        .getByRole('button', { name: /Mute/ })
        .boundingBox()
      const effect = await page.getByTestId('mixing-fx-slot-1').boundingBox()
      if (!mute || !effect) throw new Error('not laid out')
      expect(mute.y + mute.height, `${size.width}`).toBeLessThanOrEqual(
        effect.y,
      )
    }
  })

  test('fits a phone: the bands scroll inside their slot', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?strips=effects')
    const slot2 = page.getByTestId('mixing-fx-slot-2')
    await expect(slot2.getByTestId('mixing-detail-fx:2-par-01')).toBeAttached()
    const box = await slot2.boundingBox()
    expect(box?.width ?? 0).toBeLessThanOrEqual(390)
  })
})
