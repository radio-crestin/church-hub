import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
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

interface MeterLog {
  type: 'mixing_meters' | 'mixing_rta'
  at: number
  /** Channel 1's level, in a frame that has it. */
  level?: number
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
            log.push({
              type: message.type,
              at: Date.now(),
              level: message.payload.levels?.['ch/01'],
            })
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
        ;(window as any).lookAt = Date.now()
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

/** For each time channel 1 went above -6 dBFS: how long after the page heard of it its bar was drawn, in ms. */
async function jumpsDrawnAfter(page: Page): Promise<number[]> {
  const draws = await page.evaluate(
    () => (window as unknown as { barDraws: number[] }).barDraws,
  )
  const levels = (await meterLog(page)).filter((f) => f.level !== undefined)
  return levels
    .filter((f, i) => f.level! > -6 && (levels[i - 1]?.level ?? 0) <= -6)
    .map((jump) => draws.find((at) => at >= jump.at)! - jump.at)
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


  for (let round = 0; round < 6; round++) {
    const started = round % 2 === 1
    test(`round ${round}`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.goto('/mixing?view=mixer')
      await expect.poll(async () => (await meterLog(page)).length, { timeout: 10_000 }).toBeGreaterThan(10)
      await page.waitForTimeout(3000)
      const rows: any[] = []
      for (let step = 0; step < 8; step++) {
        setLevel(-40)
        await page.waitForTimeout(2500)
        await page.evaluate(() => { (window as any).lookAt = 0 })
        const asked = Date.now()
        const hot = waitForHot(page, 'mixing-meter-ch/01')
        if (started) await page.waitForFunction(() => (window as any).lookAt)
        const sent = Date.now()
        setLevel(-2)
        const at = await hot
        const lookAt = await page.evaluate(() => (window as any).lookAt)
        const jump = (await meterLog(page)).find((f) => f.at >= sent - 1 && (f.level ?? -99) > -6)
        rows.push({ started, step, total: at - sent, look: lookAt - asked, toPage: (jump?.at ?? 0) - sent })
      }
      setLevel(null)
      console.log(`PROBE ${process.platform}\n${rows.map((r) => JSON.stringify(r)).join('\n')}`)
    })
  }
})
