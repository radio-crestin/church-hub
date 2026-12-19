import { readFileSync } from 'node:fs'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * A stop the audio process can't answer never leaves a take stuck running
 * (CH-333): on the practice mixer, a recording whose writer stalls once it is
 * stopped (a disk that doesn't answer, through the test-only
 * `/api/mixing/test/recording-stall`) still ends within the stop's timeout,
 * as interrupted with why; its USB routing goes back, no restore point
 * outlives it, and the next recording starts. A stall in the disk sync after
 * the last frames doesn't hold the stop at all: it answers done, the files
 * already readable to their end, and a delete waits for them to close.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface Text {
  key: string
  params?: Record<string, unknown>
}

interface Recording {
  id: string
  name: string
  status: string
  durationMs: number
  error: Text | null
}

/** The server's own limit on a stop (stopRecording's STOP_TIMEOUT_MS); the audio process answers within 5 s. */
const STOP_TIMEOUT_MS = 10_000
/** Longer than the audio process's 5 s: its stop can't answer. */
const STALL_MS = 8_000

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

/** Restore points on the console connected now. */
async function pendingCount(request: APIRequestContext): Promise<number> {
  const { consoleId } = await tool<{ consoleId: string }>(
    request,
    'usb_routing_get',
  )
  const { pending } = await tool<{ pending: { consoleId: string }[] }>(
    request,
    'usb_routing_pending',
  )
  return pending.filter((p) => p.consoleId === consoleId).length
}

async function recordingById(request: APIRequestContext, id: string) {
  const { recordings } = await tool<{ recordings: Recording[] }>(
    request,
    'recording_list',
  )
  return recordings.find((r) => r.id === id)
}

/** Starts a recording that changes the USB routing, and lets it write a second of audio. */
async function record(request: APIRequestContext, name: string) {
  const started = await tool<{
    status: string
    recording: Recording
  }>(request, 'recording_start', { name, routing: 'apply' })
  expect(started.status).toBe('recording')
  expect(await pendingCount(request)).toBe(1)
  const { id } = started.recording
  await expect
    .poll(async () => (await recordingById(request, id))?.durationMs ?? 0)
    .toBeGreaterThan(1000)
  return id
}

async function stall(
  request: APIRequestContext,
  stall: { drainMs?: number; syncMs?: number },
) {
  const res = await request.post('/api/mixing/test/recording-stall', {
    data: stall,
  })
  expect(res.status(), await res.text()).toBe(200)
}

/** Its RIFF size says how long the file is: what was written so far is readable without the final sync. */
function readableToItsEnd(file: string) {
  const wav = readFileSync(file)
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  expect(wav.readUInt32LE(4) + 8).toBe(wav.length)
}

test.describe('Mixing: a recording stop the audio process can’t answer', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('ends the take within its timeout, puts the routing back and lets the next recording start', async ({
    request,
  }) => {
    test.setTimeout(60_000)
    const stuck = await record(request, 'Stuck stop')
    await stall(request, { drainMs: STALL_MS })

    const asked = Date.now()
    const stopped = await tool<Recording>(request, 'recording_stop')
    const tookMs = Date.now() - asked
    expect(tookMs).toBeLessThan(STOP_TIMEOUT_MS)
    expect(stopped).toMatchObject({
      id: stuck,
      status: 'interrupted',
      error: { key: 'recordingError.stopTimedOut' },
    })
    // As long as the server heard it was (the last levels), the audio past that kept in its files.
    expect(stopped.durationMs).toBeGreaterThan(500)
    // The restore point went back with it: none outlives the take.
    expect(await pendingCount(request)).toBe(0)

    // The console is free while the stalled writer still holds its files.
    const next = await record(request, 'After the stuck stop')
    const done = await tool<Recording>(request, 'recording_stop')
    expect(done).toMatchObject({ id: next, status: 'done', error: null })
    expect(await pendingCount(request)).toBe(0)

    // Once the stalled writer closed its files, the take keeps why it ended.
    await wait(Math.max(0, STALL_MS - (Date.now() - asked)) + 1500)
    expect(await recordingById(request, stuck)).toMatchObject({
      status: 'interrupted',
      error: { key: 'recordingError.stopTimedOut' },
    })
    for (const id of [stuck, next]) {
      await tool(request, 'recording_delete', { recordingId: id })
    }
  })

  test('a disk sync that stalls doesn’t hold the stop: done, its files readable to their end, a delete waits for them', async ({
    request,
  }) => {
    test.setTimeout(60_000)
    const id = await record(request, 'Slow disk')
    await stall(request, { syncMs: STALL_MS })

    const asked = Date.now()
    const stopped = await tool<Recording>(request, 'recording_stop')
    expect(Date.now() - asked).toBeLessThan(STALL_MS / 2)
    expect(stopped).toMatchObject({ id, status: 'done', error: null })
    expect(await pendingCount(request)).toBe(0)

    const files = await tool<{ tracks: { file: string }[] }>(
      request,
      'recording_files',
      { recordingId: id },
    )
    expect(files.tracks).toHaveLength(32)
    for (const track of files.tracks) readableToItsEnd(track.file)

    // A delete waits for the audio process to close its files (Windows can't remove open ones).
    await tool(request, 'recording_delete', { recordingId: id })
    expect(Date.now() - asked).toBeGreaterThanOrEqual(STALL_MS - 500)
    expect(await recordingById(request, id)).toBeUndefined()
  })
})
