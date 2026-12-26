import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Meters and the EQ's analyser keep up with an X Air console (T-298), as X
 * AIR Edit does: the real X Air driver talks UDP to an XR18 emulator that
 * streams its banks every 50 ms. Frames reach the page at the console's rate
 * with no gap, and a level that jumps on the console shows on screen at once.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator
let osc: OscClient

interface MeterLog {
  type: 'mixing_meters' | 'mixing_rta'
  at: number
}

/** Records every meter frame the page's socket receives, with its arrival time. */
async function logMeterFrames(page: Page) {
  await page.addInitScript(() => {
    const log: MeterLog[] = []
    ;(window as unknown as { meterLog: MeterLog[] }).meterLog = log
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(...args: ConstructorParameters<typeof WebSocket>) {
        super(...args)
        this.addEventListener('message', (event) => {
          if (typeof event.data !== 'string') return
          if (!event.data.startsWith('{"type":"mixing_')) return
          const message = JSON.parse(event.data)
          if (
            message.type === 'mixing_meters' ||
            message.type === 'mixing_rta'
          ) {
            log.push({ type: message.type, at: Date.now() })
          }
        })
      }
    }
  })
}

const meterLog = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { meterLog: MeterLog[] }).meterLog,
  ) as Promise<MeterLog[]>

/** Frames of one kind received in the last `ms`: how many a second, and the longest wait between two. */
async function frameRate(page: Page, type: MeterLog['type'], ms: number) {
  const from = Date.now()
  await page.waitForTimeout(ms)
  const times = (await meterLog(page))
    .filter((f) => f.type === type && f.at >= from)
    .map((f) => f.at)
  const gaps = times.slice(1).map((at, i) => at - times[i]!)
  return {
    perSecond: (times.length * 1000) / ms,
    longestGap: Math.max(0, ...gaps),
  }
}

/**
 * Waits on the page for amber in a meter canvas (a level above -6 dBFS), and
 * returns when it first showed (Date.now), checked on every animation frame.
 */
function waitForHot(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate(
    (node) =>
      new Promise<number>((resolve, reject) => {
        const canvas = node as HTMLCanvasElement
        const ctx = canvas.getContext('2d')!
        const give = setTimeout(() => reject(new Error('never hot')), 5000)
        const look = () => {
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
          for (let at = 0; at < data.length; at += 4) {
            const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
            // `meter-hot` amber in either theme: red and green well above blue.
            if (r > 140 && g > 90 && b < 80 && r > g) {
              clearTimeout(give)
              resolve(Date.now())
              return
            }
          }
          requestAnimationFrame(look)
        }
        look()
      }),
  )
}

/** Sets channel 1's level on the console (its /meters/1 index 0), or clears it. */
function setLevel(db: number | null) {
  osc.send('/-emu/level', db === null ? -1 : 0, db ?? 0)
}

test.describe('Mixing meters against an X Air console', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/01/config/name', 'Pastor')
    emulator.mixer.send('/ch/01/mix/on', 1)
    osc = new OscClient('127.0.0.1', emulator.port)
    await osc.bind()
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    osc.close()
    await emulator.close()
  })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
    await logMeterFrames(page)
  })

  test('levels reach the page at the console rate, a jump shows at once, and they stop with the page', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.goto('/mixing?view=mixer')
    await expect
      .poll(async () => (await meterLog(page)).length, { timeout: 10_000 })
      .toBeGreaterThan(10)
    // The console's 20 a second, none held back (a 50 ms throttle dropped some).
    const rate = await frameRate(page, 'mixing_meters', 3000)
    expect(rate.perSecond).toBeGreaterThanOrEqual(16)
    expect(rate.longestGap).toBeLessThan(300)

    // A level jumping on the console shows in amber within a frame or two of the console's (the first step warms up).
    const latencies: number[] = []
    for (let step = 0; step < 8; step++) {
      setLevel(-40)
      // The bar and its peak tick fall back below -6 dB (a 1.5 s hold).
      await page.waitForTimeout(2500)
      const hot = waitForHot(page, 'mixing-meter-ch/01')
      const sent = Date.now()
      setLevel(-2)
      latencies.push((await hot) - sent)
    }
    setLevel(null)
    const median = latencies.slice(1).sort((a, b) => a - b)[3]!
    expect(median).toBeLessThan(90)

    // Still at the console's rate past its 10 s subscription: renewed in time.
    const later = await frameRate(page, 'mixing_meters', 2000)
    expect(later.perSecond).toBeGreaterThanOrEqual(16)

    // A view without meters unsubscribes: the console stops at once, not 10 s later.
    await page.getByTestId('sidebar-mixing-view-recordings').click()
    await page.waitForTimeout(1000)
    const sent = emulator.sent.get('/meters/1')
    // Nothing may come: twenty frames' time.
    await page.waitForTimeout(1000)
    expect(emulator.sent.get('/meters/1')).toBe(sent)
  })

  test("the EQ's analyser streams at the console rate, and keeps streaming as it moves to another channel", async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/01-select').click()
    await expect
      .poll(
        async () =>
          (await meterLog(page)).filter((f) => f.type === 'mixing_rta').length,
        { timeout: 10_000 },
      )
      .toBeGreaterThan(10)
    const rate = await frameRate(page, 'mixing_rta', 2000)
    expect(rate.perSecond).toBeGreaterThanOrEqual(16)
    expect(rate.longestGap).toBeLessThan(300)

    const moving = frameRate(page, 'mixing_rta', 2000)
    await page.getByTestId('mixing-strip-ch/02-select').click()
    expect((await moving).longestGap).toBeLessThan(300)
    await expect(page.getByTestId('mixing-eq-rta')).toBeVisible()
  })
})
