import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { PROBLEM_MIX, writeProblemMix } from './helpers/problem-mix'

/**
 * The mix analysis for the mixing agents (CH-313): audio_capture,
 * audio_analyze and audio_spectrogram.
 * - A known-problem multitrack (helpers/problem-mix: a ringing 2.5 kHz, a
 *   320 Hz build-up, a compressed and gated post, a second mic 2 ms late and
 *   inverted, keys masking the vocal) imported as a recording: the Rust
 *   measures must find each problem.
 * - The practice mixer's USB sends captured as routed, the console's routing
 *   untouched, then measured and drawn.
 * - While a recording runs, a capture reads the recording's own files and
 *   records nothing beside it (the live-service rule).
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The console's USB routing as read, without when it was read. */
async function routing(request: APIRequestContext) {
  const { readAt: _readAt, ...report } = await tool(request, 'usb_routing_get')
  return report
}

interface Track {
  track: number
  name: string
  channel?: number
  point?: string
  silent: boolean
  peakDbfs: number
  lufsIntegrated: number | null
  noiseFloorDbfs: number
  gate: { closedShare: number; openings: number }
  bands: { hz: number; db: number | null }[]
  ringing: { hz: number; excessDb: number; q: number; feedbackRisk: boolean }[]
  buildups: { hz: number; excessDb: number }[]
}

interface Analysis {
  sampleRate: number
  durationS: number
  tracks: Track[]
  masking: { a: number; b: number; bands: { hz: number; share: number }[] }[]
  pairs: ({ a: number; b: number; kind: string } & Record<string, unknown>)[]
}

interface Capture {
  captureId?: string
  id: string
  source: 'usb' | 'recording'
  recordingId?: string
  durationS: number
  tracks: {
    track: number
    usb: number
    label: string
    channel?: number
    point: string
  }[]
  missing: string[]
}

test.describe('Mixing: the mix analysis (capture, measures, spectrogram)', () => {
  let folder = ''
  const recordings: string[] = []

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    folder = mkdtempSync(join(tmpdir(), 'church-hub-problem-mix-'))
    writeProblemMix(folder, 'Problem')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/recording_stop', { data: {} })
    for (const recordingId of recordings) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
    await request.post('/api/mixing/disconnect')
    rmSync(folder, { recursive: true, force: true })
  })

  test('finds the known problems in a recording: ringing, build-up, compression, gate, delay, masking', async ({
    request,
  }) => {
    test.setTimeout(120_000)
    const started = await tool<{ recording: { id: string } }>(
      request,
      'recording_import',
      { path: folder, name: 'Problem mix' },
    )
    const recordingId = started.recording.id
    recordings.push(recordingId)
    await expect
      .poll(
        async () => {
          const { recordings: all } = await tool<{
            recordings: { id: string; status: string }[]
          }>(request, 'recording_list', {})
          return all.find((r) => r.id === recordingId)?.status
        },
        { timeout: 30_000 },
      )
      .toBe('done')

    const analysis = await tool<Analysis>(request, 'audio_analyze', {
      recordingId,
      pairs: [
        { a: 1, b: 2, kind: 'prepost' },
        { a: 1, b: 3, kind: 'delay' },
      ],
    })
    expect(analysis.sampleRate).toBe(48_000)
    expect(analysis.tracks.map((t) => t.name)).toEqual(PROBLEM_MIX.tracks)
    const [vocal, post, , keys] = analysis.tracks

    // The ringing resonance: found within a few Hz, narrow and feedback-prone.
    const ring = vocal?.ringing.find(
      (r) => Math.abs(r.hz - PROBLEM_MIX.ringingHz) < 20,
    )
    expect(ring, JSON.stringify(vocal?.ringing)).toBeTruthy()
    expect(ring?.feedbackRisk).toBe(true)
    expect(ring?.q).toBeGreaterThan(15)
    // The broad build-up at 320 Hz: its third-octave band stands out; the keys have none.
    expect(vocal?.buildups.map((b) => b.hz)).toContain(PROBLEM_MIX.buildupHz)
    expect(keys?.ringing).toEqual([])
    expect(keys?.buildups).toEqual([])
    // Loudness, levels and the gate on the post.
    expect(vocal?.lufsIntegrated).toBeLessThan(-10)
    expect(vocal?.lufsIntegrated).toBeGreaterThan(-30)
    expect(vocal?.noiseFloorDbfs).toBeLessThan(-60)
    expect(post?.gate.closedShare).toBeGreaterThan(0.1)
    expect(post?.gate.openings).toBeGreaterThan(0)

    const prepost = analysis.pairs.find(
      (p) => p.kind === 'prepost',
    ) as unknown as {
      ratio: number
      gatedShare: number
      eq: { hz: number; db: number }[]
    }
    // 2:1 compression, the gate closing on the whisper, the 320 Hz cut.
    expect(prepost.ratio).toBeGreaterThan(1.5)
    expect(prepost.ratio).toBeLessThan(2.6)
    expect(prepost.gatedShare).toBeGreaterThan(0.1)
    const cut = prepost.eq.find((b) => b.hz === PROBLEM_MIX.buildupHz)
    expect(cut?.db).toBeLessThan(-4)
    expect(post?.buildups).toEqual([])

    const delay = analysis.pairs.find((p) => p.kind === 'delay') as unknown as {
      delayMs: number
      inverted: boolean
      confidence: number
    }
    expect(delay.delayMs).toBeCloseTo(PROBLEM_MIX.delayMs, 1)
    expect(delay.inverted).toBe(true)
    expect(delay.confidence).toBeGreaterThan(0.5)

    // The keys play at the vocal's level in the same range: they mask it.
    expect(
      analysis.masking.some(
        (m) => m.a === 1 && m.b === 4 && m.bands.length > 0,
      ),
    ).toBe(true)
  })

  test("captures the practice mixer's USB sends without touching its routing", async ({
    request,
  }) => {
    test.setTimeout(90_000)
    const before = await routing(request)
    const capture = await tool<Capture>(request, 'audio_capture', {
      channels: [1, 2],
      seconds: 2,
    })
    expect(capture.source).toBe('usb')
    expect(capture.durationS).toBeGreaterThan(1.5)
    expect(capture.tracks.map((t) => t.channel)).toEqual([1, 2])
    expect(capture.tracks.every((t) => t.point === 'socket')).toBe(true)
    expect(capture.missing).toEqual([])
    expect(await routing(request)).toEqual(before)

    const analysis = await tool<Analysis>(request, 'audio_analyze', {
      captureId: capture.id,
    })
    expect(analysis.tracks).toHaveLength(2)
    expect(analysis.tracks[0]).toMatchObject({ track: 1, channel: 1 })
    // The practice band plays on channel 1: real levels came through.
    expect(analysis.tracks[0]?.silent).toBe(false)
    expect(analysis.tracks[0]?.peakDbfs).toBeLessThan(0)
    expect(analysis.tracks[0]?.bands).toHaveLength(30)

    const res = await request.post('/api/mixing/tools/audio_spectrogram', {
      data: { captureId: capture.id, track: 1 },
    })
    expect(res.status(), await res.text()).toBe(200)
    expect(res.headers()['content-type']).toBe('image/png')
    expect((await res.body()).subarray(1, 4).toString('ascii')).toBe('PNG')

    // A channel on no USB send is said, not guessed.
    const partly = await tool<Capture>(request, 'audio_capture', {
      channels: [1, 40],
      seconds: 1,
    })
    expect(partly.tracks.map((t) => t.channel)).toEqual([1])
    expect(partly.missing.join(' ')).toContain('Channel 40')
  })

  test("while a recording runs, a capture reads the recording's files and records nothing beside it", async ({
    request,
  }) => {
    test.setTimeout(90_000)
    const started = await tool<{ recording: { id: string } }>(
      request,
      'recording_start',
      // One block of 8: a debug build of the audio process writing all 32 can fall behind on a busy machine.
      {
        name: 'Live service',
        routing: 'apply',
        channels: [1, 2, 3, 4, 5, 6, 7, 8],
      },
    )
    recordings.push(started.recording.id)
    // The take's length, which its analysis needs.
    await wait(2500)

    const capture = await tool<Capture>(request, 'audio_capture', {
      channels: [1],
      seconds: 2,
    })
    expect(capture.source).toBe('recording')
    expect(capture.recordingId).toBe(started.recording.id)
    expect(capture.durationS).toBeCloseTo(2, 0)

    const analysis = await tool<Analysis>(request, 'audio_analyze', {
      captureId: capture.id,
    })
    expect(analysis.tracks[0]?.silent).toBe(false)

    // The recording ran on, untouched: it stops cleanly, not a frame dropped.
    const stopped = await tool<{ status: string; droppedFrames: number }>(
      request,
      'recording_stop',
      { recordingId: started.recording.id },
    )
    expect(stopped.status).toBe('done')
    expect(stopped.droppedFrames).toBe(0)
  })

  test('a capture that is not kept is refused, and the tools are in the API docs', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/tools/audio_analyze', {
      data: { captureId: 'cap-gone' },
    })
    expect(res.status()).toBe(404)

    const spec = await (await request.get('/api/openapi.json')).json()
    for (const name of [
      'audio_capture',
      'audio_analyze',
      'audio_spectrogram',
    ]) {
      expect(spec.paths[`/api/mixing/tools/${name}`]?.post).toBeTruthy()
    }
  })
})
