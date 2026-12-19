import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Listening at a tap point (CH-327): `audio_capture {channels, at}` on the
 * practice mixer (an X32) takes channels after their processing by setting
 * an output per channel (source its direct out, tap `at`) on a USB card
 * block for the capture's seconds, as one change-log group, then puts every
 * value back as it was. Refused while a recording runs and on an X Air.
 */

test.describe.configure({ mode: 'serial' })

async function call(
  request: APIRequestContext,
  name: string,
  data: object = {},
) {
  return request.post(`/api/mixing/tools/${name}`, { data })
}

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await call(request, name, data)
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const pad = (n: number) => String(n).padStart(2, '0')
const OUTPUTS = [
  ...Array.from({ length: 16 }, (_, i) => `/outputs/main/${pad(i + 1)}`),
  ...Array.from({ length: 6 }, (_, i) => `/outputs/aux/${pad(i + 1)}`),
  ...Array.from({ length: 16 }, (_, i) => `/outputs/p16/${pad(i + 1)}`),
]
/** What a capture at a tap point may change: the card blocks, every output's source and tap. */
const ADDRESSES = [
  ...['1-8', '9-16', '17-24', '25-32'].map((b) => `/config/routing/CARD/${b}`),
  ...OUTPUTS.flatMap((o) => [`${o}/src`, `${o}/pos`]),
]

async function values(request: APIRequestContext) {
  const read = await tool<{ address: string; value: string | number }[]>(
    request,
    'osc_get_parameter',
    { address: ADDRESSES },
  )
  return Object.fromEntries(read.map((r) => [r.address, r.value]))
}

interface Capture {
  id: string
  source: string
  tracks: { usb: number; channel?: number; point: string; tap?: string }[]
  warnings: string[]
  missing: string[]
}

interface Pending {
  pending: { owner: string; running: boolean; label: string }[]
}

test.describe('Mixing: listening at an X32 tap point (practice mixer)', () => {
  const recordings: string[] = []

  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await call(request, 'recording_stop')
    for (const recordingId of recordings) {
      await call(request, 'recording_delete', { recordingId })
    }
    await request.post('/api/mixing/disconnect')
  })

  test('captures two channels post-EQ, then puts every output and card block back', async ({
    request,
  }) => {
    test.setTimeout(90_000)
    const before = await values(request)
    // The demo patches P16 1-16 to Ch 1-16 before the fader, and no card block carries P16.
    expect(before['/outputs/p16/01/src']).toBe(26)
    expect(before['/outputs/p16/01/pos']).toBe('PRE')

    const capturing = tool<Capture>(request, 'audio_capture', {
      channels: [1, 2],
      at: 'post-eq',
      seconds: 3,
    })
    // While it captures: the outputs take the channels after the EQ, on the card, and the restore point is held.
    await expect
      .poll(async () => (await values(request))['/outputs/p16/01/pos'])
      .toBe('EQ->')
    const during = await values(request)
    expect(during['/outputs/p16/02/pos']).toBe('EQ->')
    expect(during['/config/routing/CARD/25-32']).toBe('P161-8')
    const held = await tool<Pending>(request, 'usb_routing_pending')
    expect(held.pending).toEqual([
      expect.objectContaining({ owner: 'listening', running: true }),
    ])

    const capture = await capturing
    expect(capture.source).toBe('usb')
    expect(capture.missing).toEqual([])
    expect(capture.tracks).toEqual([
      expect.objectContaining({
        usb: 25,
        channel: 1,
        point: 'post-eq',
        tap: 'EQ->',
      }),
      expect.objectContaining({
        usb: 26,
        channel: 2,
        point: 'post-eq',
        tap: 'EQ->',
      }),
    ])
    // The personal mixers on P16 1-2 heard the channels before the fader: the move is said.
    expect(capture.warnings.join(' ')).toContain('P16 (Ultranet) output 1')

    expect(await values(request)).toEqual(before)
    expect(
      (await tool<Pending>(request, 'usb_routing_pending')).pending,
    ).toEqual([])

    // One group set the taps, one put them back, both in the change log.
    const res = await request.get('/api/mixing/changes?limit=50')
    expect(res.ok()).toBe(true)
    const { changes } = (await res.json()).data as {
      changes: { groupId: string; reason: string | null; change: object }[]
    }
    const set = changes.filter((c) => c.reason?.startsWith('Capture of Ch 1'))
    const back = changes.filter((c) =>
      c.reason?.startsWith('Put back: Capture of Ch 1'),
    )
    expect(set).toHaveLength(3)
    expect(new Set(set.map((c) => c.groupId)).size).toBe(1)
    expect(back).toHaveLength(3)
    expect(new Set(back.map((c) => c.groupId)).size).toBe(1)

    const analysis = await tool<{ tracks: unknown[] }>(
      request,
      'audio_analyze',
      { captureId: capture.id },
    )
    expect(analysis.tracks).toHaveLength(2)
  })

  test('a capture at a tap point is refused while a recording runs; as routed it reads the recording', async ({
    request,
  }) => {
    test.setTimeout(90_000)
    const started = await tool<{ recording: { id: string } }>(
      request,
      'recording_start',
      { name: 'Live service', routing: 'apply', channels: [1, 2, 3, 4] },
    )
    recordings.push(started.recording.id)
    const before = await values(request)

    const refused = await call(request, 'audio_capture', {
      channels: [1],
      at: 'pre-fader',
      seconds: 1,
    })
    expect(refused.status()).toBe(409)
    const body = await refused.json()
    expect(JSON.stringify(body)).toContain('busy.recordingTaps')
    expect(await values(request)).toEqual(before)

    const stopped = await tool<{ status: string }>(request, 'recording_stop', {
      recordingId: started.recording.id,
    })
    expect(stopped.status).toBe('done')
  })

  test('`at` needs channels, never the main mix', async ({ request }) => {
    const res = await call(request, 'audio_capture', {
      main: true,
      at: 'post-fader',
      seconds: 1,
    })
    expect(res.status()).toBe(400)
  })
})

test.describe('Mixing: listening at a tap point on an X Air', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('is refused: its USB sends each have their own tap', async ({
    request,
  }) => {
    const res = await call(request, 'audio_capture', {
      channels: [1],
      at: 'post-eq',
      seconds: 1,
    })
    expect(res.status()).toBe(400)
    expect(await res.text()).toContain('capture without `at`')
  })
})
