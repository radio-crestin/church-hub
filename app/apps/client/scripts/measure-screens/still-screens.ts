/**
 * What each screen goes on doing with nobody touching it, counted, so a busy
 * machine doesn't spoil it: requests, socket messages, changes to the page
 * and animations that never end. Many screens at once, each in its own tab.
 *
 *   bun scripts/measure-screens/still-screens.ts <work dir> <port> <out file>
 */
import { appendFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { Api } from './api'
import { startInstalledApp } from './installed-app'
import { launchMeasuredBrowser, openWindow } from './measured-window'
import { churchIds, copyChurch, fill } from './round'
import { DISPLAY_WINDOWS, SCREENS, type Screen } from './screens'

const TABS_AT_ONCE = 40
const SETTLE_MS = 12_000
const STILL_MS = 60_000

const [workDir, port, out] = process.argv.slice(2)
if (!workDir || !port || !out)
  throw new Error('usage: still-screens.ts <work dir> <port> <out file>')

const runDir = join(workDir, `run-${port}`)
copyChurch(workDir, runDir)
const app = await startInstalledApp({
  installRoot: join(workDir, 'install'),
  dataDir: runDir,
  port: Number(port),
})
const api = new Api(app.url)
await api.signIn()
const ids = await churchIds(api)
const measured = await launchMeasuredBrowser(api)

async function stillScreen(screen: Screen) {
  const window = await openWindow(measured, fill(screen.path, ids))
  const messages: Record<string, number> = {}
  await window.cdp.send('Network.enable')
  const count =
    (way: string) => (event: { response: { payloadData: string } }) => {
      const type =
        /"type":"([^"]+)"/.exec(event.response.payloadData)?.[1] ?? '?'
      messages[`${way} ${type}`] = (messages[`${way} ${type}`] ?? 0) + 1
    }
  window.cdp.on('Network.webSocketFrameReceived', count('in'))
  window.cdp.on('Network.webSocketFrameSent', count('out'))
  await Bun.sleep(SETTLE_MS)
  const requests = { ...window.requests }
  for (const kind of Object.keys(messages)) delete messages[kind]
  await window.page.evaluate(() => {
    const changed: Record<string, number> = {}
    ;(globalThis.window as unknown as { __changed: typeof changed }).__changed =
      changed
    new MutationObserver((records) => {
      for (const { target, type } of records) {
        const element = (
          target instanceof Element ? target : target.parentElement
        ) as Element
        const name =
          element?.closest('[data-testid]')?.getAttribute('data-testid') ??
          element?.tagName
        const key = `${name} ${type}`
        changed[key] = (changed[key] ?? 0) + 1
      }
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    })
  })
  await Bun.sleep(STILL_MS)
  const seen = await window.page.evaluate(() => ({
    changed: (
      globalThis.window as unknown as { __changed: Record<string, number> }
    ).__changed,
    animations: document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => {
        const effect = a.effect as KeyframeEffect
        const element = effect?.target
        return `${(a as CSSAnimation).animationName ?? 'transition'} on ${
          element?.closest('[data-testid]')?.getAttribute('data-testid') ??
          element?.className.toString().slice(0, 60)
        }`
      }),
    media: [...document.querySelectorAll('video')].filter((v) => !v.paused)
      .length,
    elements: document.querySelectorAll('*').length,
  }))
  await window.page.close()
  const sent = Object.fromEntries(
    Object.entries(window.requests)
      .map(([kind, n]) => [kind, n - (requests[kind] ?? 0)] as const)
      .filter(([, n]) => n > 0),
  )
  return { screen: screen.id, requests: sent, messages, ...seen }
}

try {
  writeFileSync(out, '')
  const waiting = [...SCREENS, ...DISPLAY_WINDOWS]
  await Promise.all(
    Array.from({ length: TABS_AT_ONCE }, async () => {
      for (let screen = waiting.shift(); screen; screen = waiting.shift()) {
        const { id } = screen
        const result = await stillScreen(screen).catch((error: Error) => ({
          screen: id,
          failed: error.message.slice(0, 300),
        }))
        appendFileSync(out, `${JSON.stringify(result)}\n`)
      }
    }),
  )
} finally {
  await measured.browser.close()
  await app.stop()
  rmSync(runDir, { recursive: true, force: true })
}
