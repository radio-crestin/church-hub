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
 * with no gap, and a level that jumps on the console shows on screen at once.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator
let osc: OscClient


test.describe('Meter latency probe', () => {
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


  test('probe', async ({ page }) => {
    test.setTimeout(300_000)
    await setAppLanguage(page, 'en')
    await page.addInitScript(() => {
      const w = window as any
      w.arrived = 0
      const Native = window.WebSocket
      window.WebSocket = class extends Native {
        constructor(...args: ConstructorParameters<typeof WebSocket>) {
          super(...args)
          this.addEventListener('message', (event) => {
            if (typeof event.data !== 'string') return
            if (!event.data.startsWith('{"type":"mixing_meters')) return
            const level = JSON.parse(event.data).payload.levels['ch/01']
            if (!w.arrived && level > -6) w.arrived = performance.timeOrigin + performance.now()
          })
        }
      }
    })
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-meter-ch/01').waitFor()
    if (process.env.PROBE_THROTTLE) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.PROBE_THROTTLE) })
    }
    await page.waitForTimeout(3000)
    const rows: any[] = []
    const modes = ['wait', 'sync', 'every', 'now']
    for (let step = 0; step < Number(process.env.PROBE_STEPS ?? 72); step++) {
      const mode = modes[(step + Math.floor(step / 4)) % 4]!
      osc.send('/-emu/level', 0, -40)
      await page.evaluate((mode) => { (window as any).meterMode = mode }, mode)
      await page.waitForTimeout(400)
      const ticks = await page.evaluate(async () => {
        const w = window as any
        const from = w.barTicks
        await new Promise((r) => setTimeout(r, 600))
        return w.barTicks - from
      })
      await page.waitForTimeout(1600)
      const hot = page.getByTestId('mixing-meter-ch/01').evaluate(
        (node) => new Promise<any>((resolve, reject) => {
          const w = window as any
          w.arrived = 0
          const canvas = node as HTMLCanvasElement
          const ctx = canvas.getContext('2d')!
          const give = setTimeout(() => reject(new Error('never hot')), 5000)
          const frames: number[] = []
          const look = () => {
            frames.push(performance.now())
            const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
            for (let at = 0; at < data.length; at += 4) {
              const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
              if (r > 140 && g > 90 && b < 80 && r > g) {
                clearTimeout(give)
                const gaps = frames.slice(1).map((f, i) => f - frames[i]!)
                resolve({ hot: performance.timeOrigin + performance.now(), arrived: w.arrived, frame: Math.round(gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length)), frames: frames.length })
                return
              }
            }
            requestAnimationFrame(look)
          }
          look()
        }),
      )
      await page.waitForTimeout(Math.random() * 50)
      const sent = Date.now()
      osc.send('/-emu/level', 0, -2)
      const r = await hot
      rows.push({ mode, ticks, total: Math.round(r.hot - sent), toPage: Math.round(r.arrived - sent), toDraw: Math.round(r.hot - r.arrived), frame: r.frame })
    }
    osc.send('/-emu/level', -1, 0)
    const median = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]
    const lines = modes.map((mode) => {
      const of = rows.slice(4).filter((r) => r.mode === mode && r.toDraw < 5000 && r.toDraw >= 0)
      return `${mode}: total ${median(of.map((r) => r.total))} toPage ${median(of.map((r) => r.toPage))} toDraw ${median(of.map((r) => r.toDraw))} (max ${Math.max(...of.map((r) => r.toDraw))}) n ${of.length} frame ${median(of.map((r) => r.frame))} ticks/s ${median(of.map((r) => r.ticks))}`
    })
    console.log(`PROBE ${process.platform}\n${lines.join('\n')}\n${rows.map((r) => JSON.stringify(r)).join('\n')}`)
  })
})
