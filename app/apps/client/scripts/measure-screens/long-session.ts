/**
 * A long session: the same walk through the app's main screens, over and
 * over, a song going to the projector on each lap. After every lap, what the
 * window, the projector and the server hold: memory that only grows is a leak.
 *
 *   bun scripts/measure-screens/long-session.ts <work dir> <port> <out file> [laps]
 */
import { appendFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { Api } from './api'
import { startInstalledApp } from './installed-app'
import { launchMeasuredBrowser, windowCounters } from './measured-window'
import { openScreen } from './page-scripts'
import { memoryMb, processTree } from './process-use'
import { churchIds, copyChurch, fill } from './round'
import { slideMover, songWithSlides } from './slides'
import { type UnwatchedWindow, unwatchedWindows } from './unwatched-window'

const WALK = [
  '/songs',
  '/songs/{song}',
  '/bible',
  '/schedules',
  '/schedules/{program}',
  '/presentation',
  '/music',
  '/gallery',
  '/mixing',
  '/chat',
  '/settings/screens',
  '/settings/themes',
  '/settings/about',
]
const SLIDES_A_LAP = 10

const [workDir, port, out, laps = '12'] = process.argv.slice(2)
if (!workDir || !port || !out)
  throw new Error('usage: long-session.ts <work dir> <port> <out file> [laps]')

const runDir = join(workDir, `run-${port}`)
copyChurch(workDir, runDir)
const app = await startInstalledApp({
  installRoot: join(workDir, 'install'),
  dataDir: runDir,
  port: Number(port),
})
const api = new Api(app.url)
await api.signIn()
const measured = await launchMeasuredBrowser(api)
writeFileSync(out, '')
try {
  const ids = await churchIds(api)
  const openWindow = await unwatchedWindows(measured.browser, api)
  const control = await openWindow('/')
  const projector = await openWindow(`/screen/${ids.primary}`)
  await Bun.sleep(8000)
  const mover = await slideMover(api, await songWithSlides(api, 5))
  for (let lap = 1; lap <= Number(laps); lap++) {
    let openingMs = 0
    for (const path of WALK) {
      const { contentMs } = await control.evaluate(openScreen, {
        path: fill(path, ids),
        ready: null,
        quietMs: 200,
        capMs: 4000,
      })
      openingMs += contentMs
    }
    for (let i = 0; i < SLIDES_A_LAP; i++) {
      await mover.next()
      await Bun.sleep(200)
    }
    const line = {
      lap,
      openingMs: Math.round(openingMs),
      control: await held(control),
      projector: await held(projector),
      serverMb: Math.round(memoryMb(processTree(app.pid))),
      browserMb: byType(await measured.processes()),
    }
    appendFileSync(out, `${JSON.stringify(line)}\n`)
    process.stdout.write(`${JSON.stringify(line)}\n`)
  }
} finally {
  await measured.browser.close()
  await app.stop()
  rmSync(runDir, { recursive: true, force: true })
}

/** Memory of the browser's processes in MB, by what they are for. */
function byType(processes: { type: string; id: number }[]) {
  const total: Record<string, number> = {}
  for (const { type, id } of processes)
    total[type] = (total[type] ?? 0) + memoryMb([id])
  return total
}

async function held(window: UnwatchedWindow) {
  const { heapMb, nodes, listeners } = await windowCounters(window, true)
  return { heapMb: Math.round(heapMb * 10) / 10, nodes, listeners }
}
