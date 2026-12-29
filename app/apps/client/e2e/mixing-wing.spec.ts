import {
  startWingEmulator,
  type WingEmulator,
} from '@church-hub/mixer-osc/testing'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openStrip } from './helpers/mixing-panes'
import { runTool } from './helpers/mixing-tool'
import { openMixerSettings } from './helpers/open-mixer-settings'

/**
 * A Behringer WING on the screens (T-438), on one simulated from Behringer's
 * document: added by its address, the desk shows the strips and groups it has
 * and none it lacks, moves go both ways, a strip shows its own source, sends,
 * bands and whatever model its compressor holds, its outs are patched and its
 * show's scenes loaded, and what waits for a real WING is said, not offered.
 */

test.describe.configure({ mode: 'serial' })

let wing: WingEmulator

async function openDesk(page: Page, tab: string) {
  await page.goto('/mixing')
  await page.getByTestId(`mixing-strip-tab-${tab}`).click()
}

async function forgetMixer(request: APIRequestContext, at: number) {
  const { consoles } = (
    await (await request.get('/api/mixing/consoles')).json()
  ).data as { consoles: { id: string; port: number }[] }
  for (const { id, port } of consoles) {
    if (port === at) await request.delete(`/api/mixing/consoles/${id}`)
  }
}

test.describe('Mixing: a Behringer WING on the screens', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    wing = await startWingEmulator({ name: 'Main hall', model: 'wing-compact' })
    wing.move('ch/1/name', 'Pastor')
    wing.move('ch/1/in/conn/grp', 'LCL')
    wing.move('ch/1/in/conn/in', 3)
    wing.move('bus/3/name', 'Wedge')
    wing.move('main/2/name', 'Stream')
    wing.move('dca/12/name', 'Band')
    wing.openShow({
      name: 'Sunday',
      scenes: [
        { name: 'Prayer', values: [['ch/1/fdr', -20]] },
        { name: 'Worship', values: [['ch/1/fdr', -5]] },
      ],
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await forgetMixer(request, wing.port)
    await wing.close()
  })

  test('is added by its address, and says what it is', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/mixing/devices')
    await page.getByTestId('mixers-add').click()
    const add = page.getByTestId('add-mixer-window')
    await add.getByTestId('add-mixer-by-address').click()
    await add.getByLabel('IP address').fill(`127.0.0.1:${wing.port}`)
    await add.getByTestId('add-mixer-address-submit').click()
    await expect(add).toBeHidden()
    await expect(page.getByTestId('mixers-list')).toContainText('Main hall')
    await expect
      .poll(async () => {
        const res = await request.get('/api/mixing/status')
        return (await res.json()).data
      })
      .toMatchObject({
        state: 'connected',
        console: { kind: 'wing', model: 'WING Compact' },
      })
    await openMixerSettings(page)
    await expect(page.getByTestId('mixing-settings-mixer')).toContainText(
      'Firmware 3.1.0',
    )
  })

  test('the desk has the strips it has, and none it lacks', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await openDesk(page, 'channels')
    await expect(page.getByTestId('mixing-strip-ch/01')).toContainText('Pastor')
    await expect(page.getByTestId('mixing-strip-ch/40')).toHaveCount(1)
    await expect(page.getByTestId('mixing-strip-auxin/08')).toHaveCount(1)

    await page.getByTestId('mixing-strip-tab-groups').click()
    await expect(page.getByTestId('mixing-strip-dca/12')).toContainText('Band')
    await expect(page.getByTestId('mixing-strip-dca/16')).toHaveCount(1)

    await page.getByTestId('mixing-strip-tab-outputs').click()
    await expect(page.getByTestId('mixing-strip-bus/03')).toContainText('Wedge')
    await expect(page.getByTestId('mixing-strip-mtx/08')).toHaveCount(1)
    await expect(page.getByTestId('mixing-strip-main/2')).toContainText(
      'Stream',
    )

    await page.getByTestId('mixing-strip-tab-effects').click()
    await expect(page.getByTestId('mixing-fx-slot-16')).toHaveCount(1)
    // An effect by its name, loaded, with its own settings.
    const slot = page.getByTestId('mixing-fx-slot-1')
    await slot.getByLabel('Effect', { exact: true }).selectOption({
      label: 'Hall Reverb',
    })
    await expect.poll(() => wing.value('fx/1/mdl')).toBe('HALL')
    await expect(slot).toContainText('Mix')
    await expect(slot.getByRole('slider').nth(1)).toBeVisible()
    await expect(page.getByTestId('mixing-group-fxsends')).toHaveCount(0)
    await expect(page.getByTestId('mixing-group-fxreturns')).toHaveCount(0)
  })

  test('a mute here reaches it, and a fader moved on it moves here', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await openDesk(page, 'channels')
    await page.getByTestId('mixing-strip-ch/01-mute').click()
    await expect.poll(() => wing.value('ch/1/mute')).toBe(1)
    await page.getByTestId('mixing-strip-ch/01-mute').click()
    await expect.poll(() => wing.value('ch/1/mute')).toBe(0)
    wing.move('ch/1/fdr', -12)
    await expect(page.getByTestId('mixing-strip-ch/01-level')).toContainText(
      '12',
    )
  })

  test('a strip shows its own source, bands, sends and compressor', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await openDesk(page, 'channels')
    await openStrip(page, 'ch/01')
    const chain = page.getByTestId('mixing-device-chain')
    // Its source in two steps: which kind, then which one.
    const setup = chain.getByTestId('mixing-setup-device')
    await expect(setup.getByLabel('Which one').first()).toHaveValue('3')
    await setup.getByLabel('Input', { exact: true }).selectOption('A')
    await expect.poll(() => wing.value('ch/1/in/conn/grp')).toBe('A')

    await expect(chain.getByTestId('mixing-eq-band-6')).toHaveCount(1)
    await expect(chain.getByTestId('mixing-eq-band-7')).toHaveCount(0)
    await expect(chain.getByTestId('mixing-send-bus-3')).toContainText('Wedge')
    await expect(chain.getByTestId('mixing-send-matrix-8')).toHaveCount(1)
    await expect(chain.getByTestId('mixing-send-extramain-2')).toContainText(
      'Stream',
    )

    // Another compressor model: its own controls take the place of the usual ones.
    await expect(chain.getByTestId('mixing-dyn-curve')).toHaveCount(1)
    await chain
      .getByTestId('mixing-detail-channel:1-dyn-mode')
      .selectOption('76LA')
    await expect(chain.getByTestId('mixing-dyn-curve')).toHaveCount(0)
    const model = chain.getByTestId('mixing-model-settings')
    await expect(model).toContainText('Input')
    await model.getByLabel('Ratio').selectOption({ label: 'ALL' })
    await expect.poll(() => wing.value('ch/1/dyn/ratio')).toBe('ALL')
    // Undo names the knob and the models as the screen does, never by number or code.
    const undo = page.getByTestId('mixing-undo')
    await expect(undo).toHaveAccessibleName(/ · Compressor: Ratio, back to 4 /)
    await chain
      .getByTestId('mixing-detail-channel:1-dyn-mode')
      .selectOption('LA')
    await expect(undo).toHaveAccessibleName(
      / · Compressor model, back to 76 Limiter Amp /,
    )
    // A model with a "Mode" of its own: only that one is called so.
    const compressor = page.getByTestId('mixing-device-dyn')
    await expect(compressor.getByLabel('Mode', { exact: true })).toHaveCount(1)
    await expect(compressor.getByLabel('Model', { exact: true })).toHaveValue(
      'LA',
    )
    await chain
      .getByTestId('mixing-detail-channel:1-dyn-mode')
      .selectOption('COMP')
    await expect(chain.getByTestId('mixing-dyn-curve')).toHaveCount(1)
    // Two inserts, each on by itself: the effect after the fader runs with the one before it off.
    wing.move('ch/1/preins/ins', 'FX2')
    wing.move('ch/1/postins/ins', 'FX1')
    wing.move('ch/1/postins/on', 1)
    await expect(
      chain.getByTestId('mixing-insert-post-on-effect'),
    ).toContainText('Effect 1')
    for (const [effect, opacity] of [
      ['mixing-insert-on-effect', '0.5'],
      ['mixing-insert-post-on-effect', '1'],
    ] as const) {
      await expect(chain.getByTestId(effect)).toHaveCSS('opacity', opacity)
    }
    await expect(page.getByTestId('mixing-device-insert-on')).toHaveCount(0)
    // Host FX wait until a real WING was tried.
    await expect(page.getByTestId('mixing-detail-hostfx')).toHaveCount(0)
  })

  test('its outs are patched to any source', async ({ page }) => {
    await setAppLanguage(page, 'en')
    await openMixerSettings(page)
    const outs = page.getByTestId('mixing-routing-local')
    await expect(outs.getByRole('listitem')).toHaveCount(8)
    const kind = outs.getByLabel('Output 2 source')
    await expect(kind).toBeEnabled()
    await kind.selectOption('BUS')
    await expect.poll(() => wing.value('io/out/LCL/2/grp')).toBe('BUS')
    await outs.getByLabel('Which source for Output 2').selectOption('5')
    await expect.poll(() => wing.value('io/out/LCL/2/in')).toBe(5)
    await expect(
      outs.getByLabel('Which source for Output 2').locator('option:checked'),
    ).toHaveText('Bus 3 L')
    // The long lists wait folded.
    await expect(
      page.getByTestId('mixing-routing-usb').getByRole('listitem'),
    ).toHaveCount(0)
    await page.getByTestId('mixing-routing-usb-toggle').click()
    await expect(
      page.getByTestId('mixing-routing-usb').getByRole('listitem'),
    ).toHaveCount(48)
    await expect(page.getByTestId('mixer-preferences')).toHaveCount(0)
  })

  test('the scenes of its open show are listed, and one is loaded', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?dialog=snapshots')
    const scenes = page.getByTestId('mixing-console-snapshots')
    await expect(scenes).toContainText('Sunday')
    await expect(scenes).toContainText('Prayer')
    await expect(page.getByTestId('mixing-console-snapshots-save')).toHaveCount(
      0,
    )
    await scenes.getByRole('button', { name: /Load/ }).last().click()
    await page
      .getByTestId('mixing-console-snapshot-load-dialog')
      .getByRole('button', { name: 'Load' })
      .click()
    await expect
      .poll(() => Number(wing.value('ch/1/fdr')), { timeout: 20_000 })
      .toBeCloseTo(-5, 0)
  })

  test('what waits for a real WING is said, not offered', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/mixing/console-setup')
    await expect(
      page.getByTestId('mixing-not-on-mixer-consoleSetup'),
    ).toContainText('WING')
    await expect(page.getByTestId('mixing-console-setup-plan')).toHaveCount(0)
    await page.goto('/settings/mixing/effects')
    await expect(page.getByTestId('mixing-not-on-mixer-hostFx')).toBeVisible()

    const room = await runTool<{ id: string }>(request, 'room_create', {
      name: 'WING hall',
      dimensions: { length: 10, width: 8, height: 4 },
    })
    try {
      await page.goto('/mixing?view=rooms')
      await expect(page.getByTestId('room-tab-plan').first()).toBeVisible()
      await expect(page.getByTestId('room-tab-ringout')).toHaveCount(0)
      await page.getByTestId('room-tab-measure').first().click()
      await expect(
        page.getByTestId('mixing-not-on-mixer-roomMeasurement'),
      ).toContainText('WING')
    } finally {
      await runTool(request, 'room_delete', { roomId: room.id, confirm: true })
    }
  })

  test('an automation chooses among its 16 effects, and names what a compressor model has', async ({
    page,
    request,
  }) => {
    await runTool(request, 'mixing_compressor', {
      target: 'channel:2',
      mode: '76LA',
    })
    await setAppLanguage(page, 'en')
    await page.goto('/automations')
    await page.getByTestId('automation-new').click()
    await page.getByTestId('automation-when-always').click()
    await page.getByTestId('automation-another').click()
    await page.getByTestId('automation-pick-effects').click()
    await page.getByTestId('automation-pick-target').click()
    await expect(page.getByRole('option')).toHaveCount(16)
    await page.keyboard.press('Escape')
    await page.getByTestId('automation-pick-effects').click()
    await page.getByTestId('automation-pick-dynamics').click()
    await page.getByTestId('automation-pick-target').click()
    await page.getByRole('option', { name: 'Ch 2', exact: true }).click()
    await page.getByTestId('automation-pick-param').click()
    await expect(
      page.getByRole('option', { name: 'Compressor: Gain', exact: true }),
    ).toHaveCount(1)
    await expect(page.getByRole('option', { name: /setting \d/ })).toHaveCount(
      0,
    )
  })

  test('on a phone in Romanian it fits, and every name is translated', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setAppLanguage(page, 'ro')
    await openDesk(page, 'channels')
    await openStrip(page, 'ch/01')
    const chain = page.getByTestId('mixing-device-chain')
    await expect(chain.getByTestId('mixing-setup-device')).toContainText(
      'Intrare de rezervă',
    )
    const text = await page.locator('body').innerText()
    expect(text).not.toMatch(/\b(?:param|detail|routingFx|config|tool)[./]\w+/)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('one that refuses its levels says so without moving the faders', async ({
    page,
    request,
  }) => {
    const locked = await startWingEmulator({
      name: 'Locked',
      model: 'wing-compact',
      locked: true,
    })
    try {
      await runTool(request, 'osc_connect_device', {
        deviceType: 'wing',
        ip: '127.0.0.1',
        port: locked.port,
      })
      await setAppLanguage(page, 'en')
      await page.setViewportSize({ width: 390, height: 844 })
      await openDesk(page, 'channels')
      await expect(page.getByTestId('mixer-heard')).toHaveText(
        'Sends no levels',
      )
      // It comes by itself, seconds after the mixer opened: every Mute stays over the bottom bar.
      const mute = page.getByRole('button', { name: /^Mute / }).first()
      const bottomBar = page.getByTestId('mobile-tab-bar')
      const [muteAt, barAt] = [
        await mute.boundingBox(),
        await bottomBar.boundingBox(),
      ]
      expect((muteAt?.y ?? 0) + (muteAt?.height ?? 0)).toBeLessThanOrEqual(
        barAt?.y ?? 0,
      )
      await page.getByTestId('mixing-console-badge').click()
      await expect(page.getByTestId('mixing-no-levels-notice')).toContainText(
        'meters stay empty',
      )
    } finally {
      await request.post('/api/mixing/disconnect')
      await forgetMixer(request, locked.port)
      await locked.close()
    }
  })
})
