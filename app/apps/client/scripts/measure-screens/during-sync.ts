/**
 * The app while the background song sync writes thousands of songs: how long
 * the server takes to answer (a slide change, a plain read), when the slide
 * is on the projector, and how fast screens open; first without the sync.
 * The sync reads the real published libraries (<work dir>/sources), from a
 * library that lacks `MISSING` of its songs.
 *
 *   bun scripts/measure-screens/during-sync.ts <work dir> <port> <out file>
 */

import { execFileSync } from 'node:child_process'
import { copyFileSync, rmSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { join } from 'node:path'

import { Api } from './api'
import { startInstalledApp } from './installed-app'
import { launchMeasuredBrowser, openWindow } from './measured-window'
import { openScreen } from './page-scripts'
import { cpuSeconds, processTree } from './process-use'
import { churchIds, copyChurch } from './round'
import { drawnAfter, slideMover, songWithSlides, watchSlides } from './slides'
import { Database } from 'bun:sqlite'

const MISSING = 8000
const BEFORE_MS = 15_000
const SYNC_CAP_MS = 150_000
const SCREENS = ['/songs', '/gallery', '/schedules', '/bible']

const [workDir, port, out] = process.argv.slice(2)
if (!workDir || !port || !out)
  throw new Error('usage: during-sync.ts <work dir> <port> <out file>')

const runDir = join(workDir, `run-${port}`)
copyChurch(workDir, runDir)
const db = new Database(join(runDir, 'app.db'))
db.run('PRAGMA foreign_keys = ON')
const removed = db.run(
  'DELETE FROM songs WHERE id IN (SELECT id FROM songs WHERE last_presented_at IS NULL ORDER BY id DESC LIMIT ?)',
  [MISSING],
).changes
db.close()

const key = join(runDir, 'key.pem')
const cert = join(runDir, 'cert.pem')
execFileSync('openssl', [
  ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'],
  ...['-subj', '/CN=127.0.0.1', '-keyout', key, '-out', cert],
])
const sources = Bun.serve({
  port: 0,
  hostname: '127.0.0.1',
  tls: { key: Bun.file(key), cert: Bun.file(cert) },
  fetch: async (req) => {
    const file = Bun.file(join(workDir, 'sources', new URL(req.url).pathname))
    return (await file.exists())
      ? new Response(file)
      : new Response('no', { status: 404 })
  },
})
const app = await startInstalledApp({
  installRoot: join(workDir, 'install'),
  dataDir: runDir,
  port: Number(port),
  env: {
    CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `https://127.0.0.1:${sources.port}`,
    CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
    NODE_TLS_REJECT_UNAUTHORIZED: '0',
  },
})
const api = new Api(app.url)
await api.signIn()
const measured = await launchMeasuredBrowser(api)

interface Sample {
  phase: string
  at: number
  ms: number
}

const summary = (samples: number[]) => {
  const sorted = [...samples].sort((a, b) => a - b)
  const at = (share: number) =>
    Math.round(
      sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ??
        0,
    )
  return {
    count: sorted.length,
    median: at(0.5),
    p95: at(0.95),
    worst: Math.round(sorted.at(-1) ?? 0),
    overHalfSecond: sorted.filter((ms) => ms > 500).length,
  }
}

try {
  const ids = await churchIds(api)
  const projector = await openWindow(measured, `/screen/${ids.primary}`)
  const control = await openWindow(measured, '/')
  await Bun.sleep(8000)
  await watchSlides(projector.page)
  const mover = await slideMover(api, await songWithSlides(api, 4))

  let phase = 'before'
  let running = true
  const answers: Sample[] = []
  const shown: Sample[] = []
  const reads: Sample[] = []
  const opens: (Sample & { screen: string })[] = []
  const from = Date.now()
  const slides = async () => {
    while (running) {
      const [now, sentAt] = [phase, performance.timeOrigin + performance.now()]
      const ms = await mover.next()
      answers.push({ phase: now, at: Date.now() - from, ms })
      await Bun.sleep(400)
      const drawn = await drawnAfter(projector.page, sentAt)
      if (drawn !== null)
        shown.push({ phase: now, at: Date.now() - from, ms: drawn })
    }
  }
  const pings = async () => {
    while (running) {
      const [now, sentAt] = [phase, performance.now()]
      await api.get('/api/screens')
      reads.push({
        phase: now,
        at: Date.now() - from,
        ms: performance.now() - sentAt,
      })
      await Bun.sleep(100)
    }
  }
  const visits = async () => {
    while (running)
      for (const screen of SCREENS) {
        if (!running) return
        const now = phase
        const opened = await control.page.evaluate(openScreen, {
          path: screen,
          ready: null,
          quietMs: 400,
          capMs: 15_000,
        })
        opens.push({
          phase: now,
          screen,
          at: Date.now() - from,
          ms: opened.contentMs,
        })
      }
  }
  const all = Promise.all([slides(), pings(), visits()])
  const load = loadavg()[0]
  await Bun.sleep(BEFORE_MS)
  phase = 'sync'
  const syncFrom = Date.now()
  const cpu = cpuSeconds(processTree(app.pid))
  const songsBefore = await songCount()
  await api
    .put('/api/song-sources/updates/settings', { autoUpdate: true })
    .catch(() => {})
  await api.post('/api/song-sources/updates/run', { force: true })
  while (Date.now() - syncFrom < SYNC_CAP_MS) {
    await Bun.sleep(1000)
    if (
      !(await api.get<{ running: boolean }>('/api/song-sources/updates'))
        .running
    )
      break
  }
  const syncMs = Date.now() - syncFrom
  const cpuUsed = cpuSeconds(processTree(app.pid)) - cpu
  running = false
  await all
  const of = (samples: Sample[], name: string) =>
    summary(samples.filter((s) => s.phase === name).map((s) => s.ms))
  const result = {
    load,
    removed,
    added: (await songCount()) - songsBefore,
    syncMs,
    serverCpuSeconds: Math.round(cpuUsed),
    slideAnswer: { before: of(answers, 'before'), sync: of(answers, 'sync') },
    slideDrawn: { before: of(shown, 'before'), sync: of(shown, 'sync') },
    plainRead: { before: of(reads, 'before'), sync: of(reads, 'sync') },
    opens: Object.fromEntries(
      SCREENS.map((screen) => [
        screen,
        {
          before: of(
            opens.filter((o) => o.screen === screen),
            'before',
          ),
          sync: of(
            opens.filter((o) => o.screen === screen),
            'sync',
          ),
        },
      ]),
    ),
  }
  writeFileSync(
    out,
    JSON.stringify({ ...result, answers, reads, shown, all: opens }),
  )
  process.stdout.write(`${JSON.stringify(result, null, 1)}\n`)
} finally {
  await measured.browser.close()
  await app.stop()
  sources.stop(true)
  copyFileSync(join(runDir, 'sidecar.log'), `${out}.log`)
  rmSync(runDir, { recursive: true, force: true })
}

async function songCount() {
  const { total } = await api.get<{ total: number }>('/api/songs?limit=1')
  return total
}
