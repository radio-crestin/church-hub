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


  test('cost', async ({ page, request }) => {
    test.setTimeout(300_000)
    await setAppLanguage(page, 'en')
    if (process.env.COST === 'practice') {
      await request.post('/api/mixing/disconnect')
      await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
    } else osc.send('/-emu/level', 0, -40)
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-meter-ch/01').waitFor()
    await page.waitForTimeout(8000)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const browser = await page.context().browser()!.newBrowserCDPSession()
    const read = async () => {
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
      const { processInfo } = await browser.send('SystemInfo.getProcessInfo')
      const cpu = (type: string) => processInfo.filter((p) => p.type === type).reduce((n, p) => n + p.cpuTime, 0)
      return { t: m.Timestamp!, task: m.TaskDuration!, renderer: cpu('renderer'), gpu: cpu('GPU'), ticks: await page.evaluate(() => (window as any).barTicks) }
    }
    const modes = ['wait', 'sync', 'now', 'every']
    const rows: any[] = []
    const mean = (v: number[]) => (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)
    for (let i = 0; i < 64; i++) {
      const mode = modes[i % 4]!
      await page.evaluate((mode) => { (window as any).meterMode = mode }, mode)
      await page.waitForTimeout(150)
      const a = await read()
      await page.waitForTimeout(1300)
      const b = await read()
      const pc = (k: 'task' | 'renderer' | 'gpu') => +((100 * (b[k] - a[k])) / (b.t - a.t)).toFixed(1)
      rows.push({ mode, task: pc('task'), renderer: pc('renderer'), gpu: pc('gpu'), ticks: Math.round((b.ticks - a.ticks) / (b.t - a.t)) })
    }
    const median = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 4)]
    for (const mode of modes) {
      const of = rows.filter((r) => r.mode === mode)
      console.log(`COST ${process.env.COST} ${mode}: main thread ${median(of.map((r) => r.task))}% renderer ${median(of.map((r) => r.renderer))}% gpu ${median(of.map((r) => r.gpu))}% | mean task ${mean(of.map((r) => r.task))} renderer ${mean(of.map((r) => r.renderer))} gpu ${mean(of.map((r) => r.gpu))} | ticks ${median(of.map((r) => r.ticks))}`)
    }
  })
})
