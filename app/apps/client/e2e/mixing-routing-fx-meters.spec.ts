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

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { openMixingTab } from './helpers/mixing-tabs'

/**
 * All meters (CH-323), opened from Mixer's More, against an XR18 emulator on
 * UDP: the console's other meters (sockets, USB, effects, outputs, DCAs,
 * automix) draw while their window is open, and the console is asked for them
 * only then (CH-259): closing it stops the subscription.
 */

test.describe.configure({ mode: 'serial' })

const CONSOLE_BANKS = [
  '/meters/2',
  '/meters/3',
  '/meters/5',
  '/meters/7',
  '/meters/8',
]

let emulator: Xr18Emulator

async function streaming(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/meters/streaming')).json())
    .data as { levels: boolean; rta: boolean; console: boolean }
}

/** How many pixels of a meter's canvas are clearly the `meter` green. */
async function greenInk(page: Page, testId: string): Promise<number> {
  // The faders behind the window have some of the same meters.
  const all = page.getByTestId('mixing-meters-dialog')
  return all.getByTestId(testId).evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const { data } = canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let at = 0; at < data.length; at += 4) {
      const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
      if (g > r + 40 && g > b + 20) count++
    }
    return count
  })
}

test.describe('Mixing: all meters on an X Air', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    // A named channel that is on reads about -30 dBFS: socket 1, USB send 1 and DCA 1 follow it.
    emulator.mixer.send('/ch/01/config/name', 'Pastor')
    emulator.mixer.send('/ch/01/mix/on', 1)
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect((await res.json()).data.state).toBe('connected')
  })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('the console streams its other meters only while they are on screen', async ({
    page,
    request,
  }) => {
    expect((await streaming(request)).console).toBe(false)
    expect(emulator.meterBanks()).not.toContain('/meters/2')

    await page.goto('/mixing')
    await selectAction(page, 'mixing-actions-menu', 'mixing-open-meters')
    const meterWindow = page.getByTestId('mixing-meters-dialog')
    await expect(meterWindow.getByTestId('mixing-console-meters')).toBeVisible()
    await expect.poll(async () => (await streaming(request)).console).toBe(true)
    await expect
      .poll(() => emulator.meterBanks())
      .toEqual(expect.arrayContaining(CONSOLE_BANKS))

    // Each group shows its meters: 16 sockets and the aux in, 18 USB each way, 4 DCAs, 16 automix gains.
    const meters = (group: string) =>
      page.getByTestId(`mixing-console-meters-${group}`).locator('li')
    await expect(meters('inputs')).toHaveCount(17)
    await expect(meters('usbIn')).toHaveCount(18)
    await expect(meters('effects')).toHaveCount(8)
    await expect(meters('outputs')).toHaveCount(8)
    await expect(meters('ultranet')).toHaveCount(16)
    await expect(meters('usbOut')).toHaveCount(18)
    await expect(meters('dca')).toHaveCount(4)
    await expect(meters('automix')).toHaveCount(16)

    // The levels arrive and draw: socket 1, what USB send 1 carries, DCA 1.
    for (const id of ['in/01', 'out/usb/01', 'dca/1']) {
      await expect
        .poll(() => greenInk(page, `mixing-meter-${id}`))
        .toBeGreaterThan(0)
    }
    // A socket nothing comes into stays at the floor.
    expect(await greenInk(page, 'mixing-meter-in/16')).toBe(0)

    // Closed, the faders behind it still show the DCAs' levels. Another tab: nobody
    // watches, the console's subscription runs out (10 s) and isn't renewed.
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('mixing-console-meters')).toHaveCount(0)
    await openMixingTab(page, 'recordings')
    await expect
      .poll(async () => (await streaming(request)).console)
      .toBe(false)
    await expect
      .poll(
        () => emulator.meterBanks().filter((b) => CONSOLE_BANKS.includes(b)),
        { timeout: 15_000 },
      )
      .toEqual([])
  })

  test('on a phone the meters wrap inside the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?dialog=meters')
    const inputs = page.getByTestId('mixing-console-meters-inputs')
    await expect(inputs).toBeVisible()
    const box = await inputs.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflows).toBe(false)
  })
})
