/**
 * How long a screen takes to open right after the app started, and again
 * after each of the screens before it: finds what one screen leaves behind
 * that slows another.
 *
 *   bun scripts/measure-screens/open-after.ts <work dir> <port> <path> <path before>…
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { Api } from './api'
import { startInstalledApp } from './installed-app'
import {
  launchMeasuredBrowser,
  openWindow,
  windowCounters,
} from './measured-window'
import { openScreen } from './page-scripts'
import { churchIds, copyChurch, fill } from './round'

const [workDir, port, path, ...before] = process.argv.slice(2)
if (!workDir || !port || !path)
  throw new Error('usage: open-after.ts <work dir> <port> <path> <before>…')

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
try {
  const ids = await churchIds(api)
  const window = await openWindow(measured, '/')
  await Bun.sleep(8000)
  window.page.on('console', (message) => {
    if (message.type() === 'error')
      process.stdout.write(`console: ${message.text().slice(0, 300)}\n`)
  })
  const open = async (to: string) => {
    const from = await windowCounters(window)
    const opened = await window.page.evaluate(openScreen, {
      path: fill(to, ids),
      ready: null,
      quietMs: 500,
      capMs: 15_000,
    })
    const after = await windowCounters(window)
    process.stdout.write(
      `${to}: content ${opened.contentMs} ms, still ${opened.settledMs} ms, main ${Math.round((after.mainSeconds - from.mainSeconds) * 1000)} ms, nodes ${after.nodes}\n`,
    )
  }
  await open('/settings/about')
  await open(path)
  await open('/settings/about')
  await open(path)
  for (const other of before) {
    await open(other)
    await open('/settings/about')
    await open(path)
  }
  if (window.errors.length)
    process.stdout.write(`${window.errors.join('\n')}\n`)
} finally {
  await measured.browser.close()
  await app.stop()
  rmSync(runDir, { recursive: true, force: true })
}
