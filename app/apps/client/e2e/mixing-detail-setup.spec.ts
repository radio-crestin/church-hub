import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'

/**
 * The Detail pane edits what X AIR Edit edits on a strip (CH-323), against an
 * XR18 emulator over UDP: a channel's setup (name, colour, input, USB
 * return, stereo link, main, DCAs, mute groups, automix), the gate's key,
 * a send's tap, and a bus's 31-band graphic EQ. Each write is checked on the
 * emulator itself, as the console has it.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator

/** What the emulator holds at an address, as it answers a query (an enum's index, a bitmap's number). */
async function onConsole(address: string) {
  return (await emulator.mixer.request(address)).args[0]
}

async function openStrip(page: Page, strip: string, target: string) {
  await page.goto('/mixing?view=mixer')
  await page.getByTestId(`mixing-strip-${strip}-select`).click()
  const detail = page.getByTestId('mixing-detail')
  await expect(detail).toHaveAttribute('data-target', target)
  return detail
}

test.describe('Mixing: the Detail pane on an X Air', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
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

  test("a channel's setup comes last, after its sound, and writes to the console", async ({
    page,
  }) => {
    const detail = await openStrip(page, 'ch/01', 'channel:1')
    const last = detail.locator('section[data-testid^="mixing-device-"]').last()
    await expect(last).toHaveAttribute('data-testid', 'mixing-device-setup')

    const name = detail.getByTestId('mixing-detail-channel:1-name')
    await name.fill('Pastor')
    await name.press('Enter')
    await expect.poll(() => onConsole('/ch/01/config/name')).toBe('Pastor')

    await detail.getByTestId('mixing-detail-channel:1-color').selectOption('RD')
    await expect.poll(() => onConsole('/ch/01/config/color')).toBe(1)

    await detail
      .getByTestId('mixing-detail-channel:1-config-insrc')
      .selectOption('In05')
    await expect.poll(() => onConsole('/ch/01/config/insrc')).toBe(4)

    await detail.getByTestId('mixing-detail-channel:1-preamp-rtnsw').click()
    await expect.poll(() => onConsole('/ch/01/preamp/rtnsw')).toBe(1)

    const toMain = await onConsole('/ch/01/mix/lr')
    await detail.getByTestId('mixing-detail-channel:1-mix-lr').click()
    await expect.poll(() => onConsole('/ch/01/mix/lr')).toBe(toMain ? 0 : 1)

    // The stereo link is the console's own setting, one per odd/even pair.
    await detail.getByTestId('mixing-detail-console--config-chlink-1-2').click()
    await expect.poll(() => onConsole('/config/chlink/1-2')).toBe(1)

    await detail.getByTestId('mixing-detail-channel:1-grp-dca-2').click()
    await expect.poll(() => onConsole('/ch/01/grp/dca')).toBe(0b10)
    await detail.getByTestId('mixing-detail-channel:1-grp-mute-1').click()
    await expect.poll(() => onConsole('/ch/01/grp/mute')).toBe(0b1)
    await expect(
      detail.getByTestId('mixing-detail-channel:1-grp-mute-1'),
    ).toHaveAttribute('aria-pressed', 'true')
    // Changes says the groups by number, as the chips do.
    await setMixingPane(page, 'changes', true)
    const changes = page.getByTestId('mixing-pane-changes')
    await expect(changes).toContainText('Mute groups')
    await expect(changes).toContainText('None → 1')
    await expect(changes).toContainText('None → 2')
    // A colour and a source as their lists say them.
    await expect(changes).toContainText('→ Red')
    await expect(changes).toContainText('→ In 5')

    await detail
      .getByTestId('mixing-detail-channel:1-automix-group')
      .selectOption('X')
    await expect.poll(() => onConsole('/ch/01/automix/group')).toBe(1)
  })

  test("the gate's key and a send's tap show without the full list", async ({
    page,
  }) => {
    const detail = await openStrip(page, 'ch/02', 'channel:2')
    const sidechain = detail.getByTestId('mixing-gate-sidechain')
    await sidechain
      .getByTestId('mixing-detail-channel:2-gate-keysrc')
      .selectOption('Ch01')
    await expect.poll(() => onConsole('/ch/02/gate/keysrc')).toBe(1)
    await sidechain
      .getByTestId('mixing-detail-channel:2-gate-filter-on')
      .click()
    await expect.poll(() => onConsole('/ch/02/gate/filter/on')).toBe(1)
    await expect(detail.getByTestId('mixing-dyn-sidechain')).toBeVisible()

    const send = detail.getByTestId('mixing-send-bus-1')
    await expect(send.getByTestId('mixing-detail-send:2:1-pan')).toBeVisible()
    await send.getByTestId('mixing-detail-send:2:1-tap').selectOption('PRE')
    await expect.poll(() => onConsole('/ch/02/mix/01/tap')).toBe(3)
  })

  test("a bus's graphic EQ is 31 faders", async ({ page }) => {
    const detail = await openStrip(page, 'bus/1', 'bus:1')
    await detail.getByTestId('mixing-detail-bus:1-eq-mode').selectOption('GEQ')
    await expect.poll(() => onConsole('/bus/1/eq/mode')).toBe(1)
    const geq = detail.getByTestId('mixing-geq')
    await expect(geq.getByRole('slider')).toHaveCount(31)

    const band = geq.getByTestId('mixing-detail-bus:1-geq-1k')
    await band.focus()
    await page.keyboard.press('ArrowUp')
    await expect(band).toHaveAttribute('aria-valuenow', '0.5')
    // The wire value runs 0-1 for -15…+15 dB: a boost is above the middle.
    await expect
      .poll(async () => Number(await onConsole('/bus/1/geq/1k')))
      .toBeGreaterThan(0.5)
  })
})
