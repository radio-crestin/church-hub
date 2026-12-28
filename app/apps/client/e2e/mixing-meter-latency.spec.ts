import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  answeredMs,
  type ConsoleTicks,
  listenToConsole,
  logMeterFrames,
  meterPace,
  meterPageLog,
} from './helpers/meter-pace'
import { openMixingView } from './helpers/open-mixing-view'

/**
 * Meters and the EQ's analyser keep up with an X Air console (T-298), as X
 * AIR Edit does: the real X Air driver talks UDP to an XR18 emulator that
 * streams its banks every 50 ms. Frames reach the page at the console's rate
 * with no gap, and a level that jumps on the console shows on screen at once,
 * on a slow display too.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator
let osc: OscClient
/** The console's meters, heard beside the app. */
let heard: ConsoleTicks

/** The level a meter turns amber above, in dBFS. */
const HOT_DB = -6

/** Each time channel 1's level went above HOT_DB, in what the console sent or the page received. */
function jumpsIn<T extends { level?: number }>(entries: T[]): T[] {
  const levels = entries.filter((entry) => entry.level !== undefined)
  return levels.filter(
    (entry, i) =>
      entry.level! > HOT_DB && (levels[i - 1]?.level ?? 0) <= HOT_DB,
  )
}

/** When a bar on screen turned amber, or stopped being so, and at which of the display's frames. */
interface BarTurn {
  hot: boolean
  at: number
  displayFrame: number
}

/** Notes, on every frame the display shows, whether a meter has amber in it (a level above HOT_DB). */
async function watchBar(page: Page, testId: string) {
  await page.getByTestId(testId).evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const turns: BarTurn[] = []
    const { meterLog } = window as unknown as {
      meterLog: { displayFrame: number }
    }
    Object.assign(window, { barTurns: turns })
    const isHot = () => {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
      for (let at = 0; at < data.length; at += 4) {
        const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
        // `meter-hot` amber in either theme: red and green well above blue.
        if (r > 140 && g > 90 && b < 80 && r > g) return true
      }
      return false
    }
    const look = () => {
      const hot = isHot()
      if (hot !== turns.at(-1)?.hot) {
        const { displayFrame } = meterLog
        turns.push({ hot, at: Date.now(), displayFrame })
      }
      requestAnimationFrame(look)
    }
    look()
  })
}

const barTurns = (page: Page) =>
  page.evaluate(() => (window as unknown as { barTurns: BarTurn[] }).barTurns)

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

/** A display this slow: frames this far apart. */
const SLOW_FRAME_MS = 200

/** Makes the page's display show a frame only every SLOW_FRAME_MS, and notes when channel 1's bar is drawn. */
async function slowDisplay(page: Page) {
  await page.addInitScript((frameMs) => {
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(
        () => callback(performance.now()),
        frameMs - (performance.now() % frameMs),
      )
    window.cancelAnimationFrame = (id) => window.clearTimeout(id)
    const barDraws: number[] = []
    Object.assign(window, { barDraws })
    const clear = CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect = function (...box) {
      if (this.canvas.dataset.testid === 'mixing-meter-ch/01') {
        barDraws.push(Date.now())
      }
      clear.apply(this, box)
    }
  }, SLOW_FRAME_MS)
}

/** For each jump of channel 1: how long after the page heard of it its bar was drawn, in ms. */
async function jumpsDrawnAfter(page: Page): Promise<number[]> {
  const draws = await page.evaluate(
    () => (window as unknown as { barDraws: number[] }).barDraws,
  )
  return jumpsIn((await meterPageLog(page)).frames).map(
    (jump) => draws.find((at) => at >= jump.at)! - jump.at,
  )
}

/** Channel 1's level as the page last heard it. */
const lastLevel = async (page: Page) =>
  (await meterPageLog(page)).frames.findLast((f) => f.level !== undefined)
    ?.level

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
    heard = listenToConsole(osc)
  })

  test.afterEach(() => {
    heard.stop()
    setLevel(null)
  })

  test('levels reach the page at the console rate, a jump shows at once, and they stop with the page', async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.goto('/mixing?view=mixer')
    await expect
      .poll(async () => (await meterPageLog(page)).frames.length)
      .toBeGreaterThan(10)
    await heard.watchWork(page)
    const from = Date.now()

    // Channel 1 jumps on the console, eight times.
    await watchBar(page, 'mixing-meter-ch/01')
    const barIs = (hot: boolean) =>
      expect
        .poll(async () => (await barTurns(page)).at(-1)?.hot, {
          timeout: 15_000,
        })
        .toBe(hot)
    for (let jump = 0; jump < 8; jump++) {
      setLevel(-40)
      // The bar and its peak tick fall back below -6 dB (a 1.5 s hold).
      await barIs(false)
      setLevel(-2)
      await barIs(true)
    }
    setLevel(null)
    const { frames, pings } = await meterPageLog(page)
    const sent = jumpsIn(heard.ticks)
    const received = jumpsIn(frames)
    const shown = (await barTurns(page)).filter((turn) => turn.hot)
    expect([sent, received, shown].map((jumps) => jumps.length)).toEqual([
      8, 8, 8,
    ])
    // To the page at once: the server answered two pings at most between the console sending a jump and the page having it.
    const heldBack = sent.map((jump, i) =>
      answeredMs(pings, jump.at, received[i]!.at),
    )
    expect(median(heldBack)).toBeLessThan(30)
    // On screen within a frame or two of its coming.
    const framesLate = shown.map(
      (turn, i) => turn.displayFrame - received[i]!.displayFrame,
    )
    expect(median(framesLate)).toBeLessThanOrEqual(2)
    // By the wall clock too, at the computer's best moment: work of the app's own that holds everything up is there each time.
    expect(
      Math.min(...shown.map((turn, i) => turn.at - sent[i]!.at)),
    ).toBeLessThan(90)

    // All along, past its 10 s subscription (renewed in time): the console's 20 a second, none held back (a 50 ms throttle dropped some).
    const pace = await meterPace(page, heard, 'mixing_meters', {
      from,
      seconds: 12,
    })
    console.log(
      'PACE',
      JSON.stringify(pace),
      'threads',
      heard.ticks.at(-1)?.worked,
    )
    expect(pace.missed).toBeLessThanOrEqual(0.2)
    expect(pace.longestGap).toBeLessThan(300)

    // A view without meters unsubscribes: the console stops at once, not when the subscription runs out (8 s or more
    // after its last renewal, hence the limit).
    heard.stop()
    await openMixingView(page, 'recordings')
    await expect
      .poll(() => emulator.meterBanks(), { timeout: 7000 })
      .not.toContain('/meters/1')
    const stoppedAt = emulator.sent.get('/meters/1')
    // Nothing may come: twenty frames' time.
    await page.waitForTimeout(1000)
    expect(emulator.sent.get('/meters/1')).toBe(stoppedAt)
  })

  test('on a slow display, the bars take new levels as they come', async ({
    page,
  }) => {
    await slowDisplay(page)
    await page.goto('/mixing?view=mixer')
    await expect
      .poll(async () => (await meterPageLog(page)).frames.length)
      .toBeGreaterThan(10)
    // Each jump comes a quarter of a frame later than the one before, so they can't all fall right before one.
    for (let jump = 0; jump < 8; jump++) {
      setLevel(-40)
      await page.waitForTimeout(2 * SLOW_FRAME_MS)
      await expect.poll(() => lastLevel(page)).toBe(-40)
      setLevel(-2)
      await page.waitForTimeout(2.25 * SLOW_FRAME_MS)
      await expect.poll(() => lastLevel(page)).toBe(-2)
    }
    const after = (await jumpsDrawnAfter(page)).sort((a, b) => a - b)
    expect(after).toHaveLength(8)
    // Bars that waited for the display's next frame would show half the jumps more than half a frame late.
    expect(after[4]).toBeLessThan(SLOW_FRAME_MS / 4)
  })

  test("the EQ's analyser streams at the console rate, and keeps streaming as it moves to another channel", async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/01-select').click()
    await expect
      .poll(
        async () =>
          (await meterPageLog(page)).frames.filter(
            (f) => f.type === 'mixing_rta',
          ).length,
      )
      .toBeGreaterThan(10)
    await heard.watchWork(page)
    const pace = await meterPace(page, heard, 'mixing_rta', {
      from: Date.now(),
      seconds: 2,
    })
    console.log(
      'PACE',
      JSON.stringify(pace),
      'threads',
      heard.ticks.at(-1)?.worked,
    )
    expect(pace.missed).toBeLessThanOrEqual(0.2)
    expect(pace.longestGap).toBeLessThan(300)

    const from = Date.now()
    await page.getByTestId('mixing-strip-ch/02-select').click()
    const moving = await meterPace(page, heard, 'mixing_rta', {
      from,
      seconds: 2,
    })
    expect(moving.longestGap).toBeLessThan(300)
    await expect(page.getByTestId('mixing-eq-rta')).toBeVisible()
  })
})
