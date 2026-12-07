import { execFileSync } from 'node:child_process'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  directViewer,
  type LoadViewer,
  relayViewer,
} from './helpers/shared-screen-viewers'
import { startSignalingRelay } from './helpers/signaling-relay'
import { SERVER_BASE_URL, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * The shared screens' load test (T-3028), outside the suite: the church PC
 * (this worker's test server) with 1, 10 and 30 viewers through the relay,
 * and 1 and 5 straight from it over WebRTC (a 6th is turned away). For each:
 * the latency from the slide change's API call to every viewer, the PC's
 * CPU and memory, and the bytes per change. Run it alone:
 *
 *   SHARED_SCREEN_LOAD=1 CI=1 E2E_WORKERS=1 TEST_PORT=<port> \
 *     bunx playwright test e2e/shared-screen-load.api.spec.ts
 */
test.skip(!process.env.SHARED_SCREEN_LOAD, 'Run with SHARED_SCREEN_LOAD=1')

const CHANGES = 20
const BETWEEN_MS = 500

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The PC server's process: the one listening on the test server's port. */
function serverPid(): string {
  const port = new URL(SERVER_BASE_URL).port
  return execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], {
    stdio: 'pipe',
    timeout: 5000,
  })
    .toString()
    .trim()
    .split('\n')[0]
}

/** The process's CPU time so far (s) and its memory (MB). */
function usage(pid: string) {
  const [time, rss] = execFileSync('ps', ['-o', 'time=,rss=', '-p', pid], {
    stdio: 'pipe',
    timeout: 5000,
  })
    .toString()
    .trim()
    .split(/\s+/)
  const seconds = time
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0)
  return { cpu: seconds, rssMb: Number(rss) / 1024 }
}

const percentile = (values: number[], p: number) =>
  [...values].sort((a, b) => a - b)[
    Math.min(values.length - 1, Math.floor((p / 100) * values.length))
  ]

async function presentLongSong(request: APIRequestContext) {
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E Load ${Date.now()}`,
      slides: Array.from({ length: CHANGES + 2 }, (_, i) => ({
        content: `<p>Verse ${i + 1}, line one</p><p>Verse ${i + 1}, line two</p>`,
        sortOrder: i,
      })),
    },
  })
  const songId = (await song.json()).data.id
  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
}

async function measure(
  request: APIRequestContext,
  pid: string,
  open: (url: string) => Promise<LoadViewer[]>,
) {
  await presentLongSong(request)
  const screens = (await (await request.get('/api/screens')).json()).data
  const shared = await request.post('/api/shared-screens', {
    data: { screenId: screens[0].id, expiresInHours: 1 },
  })
  const link = (await shared.json()).data as { id: string; url: string }
  const viewers = await open(link.url)
  const watching = viewers.filter((viewer) => !viewer.busy())
  await expect
    .poll(() => watching.every((viewer) => viewer.arrivals.size > 0), {
      timeout: 60_000,
    })
    .toBe(true)
  await sleep(1000)

  const latencies: number[] = []
  const bytesBefore = watching.map((viewer) => viewer.bytes())
  const before = usage(pid)
  const started = Date.now()
  for (let change = 0; change < CHANGES; change++) {
    const counts = watching.map((viewer) => viewer.arrivals.size)
    const sent = Date.now()
    await request.post('/api/presentation/navigate-temporary', {
      data: { direction: 'next', requestTimestamp: sent },
    })
    await expect
      .poll(
        () => watching.every((viewer, i) => viewer.arrivals.size > counts[i]),
        { timeout: 10_000, intervals: [5] },
      )
      .toBe(true)
    for (const viewer of watching) {
      latencies.push(Math.max(...viewer.arrivals.values()) - sent)
    }
    await sleep(BETWEEN_MS)
  }
  const after = usage(pid)
  const wall = (Date.now() - started) / 1000
  const bytesPerChange =
    watching.reduce(
      (total, viewer, i) => total + viewer.bytes() - bytesBefore[i],
      0,
    ) /
    watching.length /
    CHANGES
  for (const viewer of viewers) viewer.close()
  await request.delete(`/api/shared-screens/${link.id}`)
  return {
    watching: watching.length,
    turnedAway: viewers.length - watching.length,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    max: Math.max(...latencies),
    pcCpuPercent: Math.round(((after.cpu - before.cpu) / wall) * 1000) / 10,
    pcRssMb: Math.round(after.rssMb),
    bytesPerChangePerViewer: Math.round(bytesPerChange),
  }
}

const channelOf = (url: string) =>
  new URLSearchParams(url.split('#')[1]).get('c') as string
const roomOf = (url: string) =>
  new URLSearchParams(url.split('#')[1]).get('p') as string

test('shared screens under load', async ({ request }) => {
  test.setTimeout(600_000)
  const stopRelay = await startSignalingRelay(
    SIGNALING_RELAY_URL,
    SERVER_BASE_URL,
  )
  try {
    const pid = serverPid()
    const results: Record<string, unknown>[] = []
    for (const count of [1, 10, 30]) {
      results.push({
        way: 'relay',
        ...(await measure(request, pid, (url) =>
          Promise.all(
            Array.from({ length: count }, () =>
              relayViewer(SIGNALING_RELAY_URL, channelOf(url)),
            ),
          ),
        )),
      })
    }
    for (const count of [1, 6]) {
      results.push({
        way: 'direct',
        ...(await measure(request, pid, async (url) => {
          const viewers: LoadViewer[] = []
          for (let i = 0; i < count; i++) {
            viewers.push(
              await directViewer(
                SIGNALING_RELAY_URL,
                roomOf(url),
                channelOf(url),
              ),
            )
            await sleep(300)
          }
          return viewers
        })),
      })
    }
    process.stdout.write(`${JSON.stringify(results, null, 2)}\n`)
    test.info().annotations.push({
      type: 'load',
      description: JSON.stringify(results),
    })
  } finally {
    await stopRelay()
  }
})
