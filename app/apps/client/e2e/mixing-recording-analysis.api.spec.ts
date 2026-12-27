import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { replaceTakeFile } from './helpers/replace-take-file'

/**
 * A recording's mixer timeline and the analysis of its audio, on the practice
 * mixer: the console's state when it starts, every change while it records
 * (Church Hub's own named from the change log, one made while paused filed
 * where it resumed), the state at any moment and between two moments; each
 * track's levels and tone, the sections, waveforms, a spectrogram PNG and gain
 * suggestions. One track is replaced by a WAV of known content (a 1 kHz tone
 * at -6 dBFS) so the analysis maths is checked exactly.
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

const setFader = (request: APIRequestContext, channel: number, value: number) =>
  tool(request, 'osc_set_parameter', {
    params: [
      {
        address: `/ch/${String(channel).padStart(2, '0')}/mix/fader`,
        value,
      },
    ],
  })

/** A mono 24-bit WAV: `seconds` of a sine at `hz`, `dbfs` peak. */
function toneWav(hz: number, dbfs: number, seconds: number, rate = 48000) {
  const frames = rate * seconds
  const data = Buffer.alloc(frames * 3)
  const amp = 10 ** (dbfs / 20) * 0x7fffff
  for (let i = 0; i < frames; i++) {
    data.writeIntLE(
      Math.round(amp * Math.sin((2 * Math.PI * hz * i) / rate)),
      i * 3,
      3,
    )
  }
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVE', 8)
  head.write('fmt ', 12)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(rate, 24)
  head.writeUInt32LE(rate * 3, 28)
  head.writeUInt16LE(3, 32)
  head.writeUInt16LE(24, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

interface Recording {
  id: string
  tracks: { index: number; channel: number; name: string; file: string }[]
}

interface MixerChange {
  t: number
  address: string
  source: string
  by?: string
  paused?: true
}

interface TrackReport {
  index: number
  levels: { peakDbfs: number; p99Dbfs: number; clippedSamples: number }
  spectrum: { dominantHz: number } | null
  findings: string[]
}

test.describe("Mixing: a recording's mixer timeline and analysis", () => {
  let recording: Recording

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    await setFader(request, 1, -10)
    await setFader(request, 2, -10)
  })

  test.afterAll(async ({ request }) => {
    if (recording) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId: recording.id },
      })
    }
    await request.post('/api/mixing/disconnect')
  })

  test('records the console at the start and every change while it runs', async ({
    request,
  }) => {
    const started = await tool<{ status: string; recording: Recording }>(
      request,
      'recording_start',
      { name: 'Timeline check', routing: 'apply' },
    )
    expect(started.status).toBe('recording')
    recording = started.recording

    // The take goes on: the moves made in it are found by their time.
    await wait(600)
    await setFader(request, 1, -4)
    // Some of the take after the move.
    await wait(400)
    // Made while paused: filed where the recording resumes.
    await tool(request, 'recording_pause')
    await setFader(request, 2, -6)
    await wait(300)
    await tool(request, 'recording_resume')
    // The take's part after the pause.
    await wait(800)
    await tool(request, 'recording_stop', { recordingId: recording.id })

    const data = await tool<{ captured: boolean; changes: MixerChange[] }>(
      request,
      'recording_mixer_timeline',
      { recordingId: recording.id, format: 'data' },
    )
    expect(data.captured).toBe(true)
    const fader1 = data.changes.find((c) => c.address === '/ch/01/mix/fader')
    expect(fader1?.source).toBe('operator')
    expect(fader1?.t).toBeGreaterThan(300)
    const fader2 = data.changes.find((c) => c.address === '/ch/02/mix/fader')
    expect(fader2?.paused).toBe(true)
    expect(fader2?.t).toBeGreaterThanOrEqual(fader1?.t ?? 0)

    const digest = await tool<{
      initialState: string[]
      changes: string[]
      summary: string[]
    }>(request, 'recording_mixer_timeline', { recordingId: recording.id })
    expect(digest.initialState.length).toBeGreaterThan(0)
    expect(digest.changes.join('\n')).toContain('Fader -10 dB → -4 dB')
    expect(digest.summary.join('\n')).toContain('Ch 1')
  })

  test('gives the state at a moment, and how two moments differ', async ({
    request,
  }) => {
    const start = await tool<{ changedSinceStart: string[] }>(
      request,
      'recording_mixer_state',
      { recordingId: recording.id, at: 'start' },
    )
    expect(start.changedSinceStart).toEqual([])
    const end = await tool<{ changedSinceStart: string[]; strips: string[] }>(
      request,
      'recording_mixer_state',
      {
        recordingId: recording.id,
        at: 'end',
        strips: ['channel:1'],
        categories: ['mix'],
      },
    )
    expect(end.changedSinceStart.join('\n')).toContain('-10 dB → -4 dB')
    expect(end.strips.join('\n')).toContain('Fader: -4 dB')

    const diff = await tool<{ differenceCount: number; differences: string[] }>(
      request,
      'recording_mixer_diff',
      { a: recording.id, b: recording.id, atA: 'start', atB: 'end' },
    )
    expect(diff.differenceCount).toBeGreaterThanOrEqual(2)
    expect(diff.differences.join('\n')).toContain('-10 dB → -6 dB')
  })

  test('analyses every track, a known tone exactly', async ({ request }) => {
    const first = recording.tracks[0]!
    const files = await tool<{ tracks: { index: number; file: string }[] }>(
      request,
      'recording_files',
      { recordingId: recording.id },
    )
    const file = files.tracks.find((t) => t.index === first.index)!.file
    replaceTakeFile(file, toneWav(1000, -6, 2))

    const analysis = await tool<{
      tracks: TrackReport[]
      sections: { label: string; loudest?: true }[]
      timeline: { atMs: number; db: number }[]
      summary: string[]
      mixer: { changes: string[] } | null
    }>(request, 'recording_analyze', { recordingId: recording.id, points: 20 })
    expect(analysis.tracks).toHaveLength(recording.tracks.length)
    const tone = analysis.tracks.find((t) => t.index === first.index)!
    expect(tone.levels.peakDbfs).toBeCloseTo(-6, 0)
    expect(tone.levels.p99Dbfs).toBeCloseTo(-6, 0)
    expect(tone.levels.clippedSamples).toBe(0)
    expect(Math.abs((tone.spectrum?.dominantHz ?? 0) - 1000)).toBeLessThan(20)
    expect(analysis.sections.some((s) => s.loudest)).toBe(true)
    expect(analysis.timeline.length).toBeGreaterThan(0)
    expect(analysis.summary[0]).toMatch(/tracks have signal/)
    expect(analysis.mixer?.changes.length).toBeGreaterThan(0)

    // Cached once finished: the same answer again.
    const again = await tool<{ tracks: TrackReport[] }>(
      request,
      'recording_analyze',
      { recordingId: recording.id, points: 20, tracks: [first.index] },
    )
    expect(again.tracks).toEqual([tone])
  })

  test('draws waveforms and a spectrogram', async ({ request }) => {
    const peaks = await tool<Record<string, number[]>>(
      request,
      'recording_peaks',
      { recordingId: recording.id, bins: 50 },
    )
    expect(Object.keys(peaks)).toHaveLength(recording.tracks.length)
    const tone = peaks[String(recording.tracks[0]!.index)]!
    expect(tone).toHaveLength(50)
    expect(Math.max(...tone)).toBeCloseTo(0.5, 1)

    // Read once at 2000 and kept: every other count, and the 2000 again, come from those (all asked at once share the read).
    const [full, twice, fewer] = await Promise.all(
      [2000, 2000, 400].map((bins) =>
        tool<Record<string, number[]>>(request, 'recording_peaks', {
          recordingId: recording.id,
          bins,
        }),
      ),
    )
    const fine = full![String(recording.tracks[0]!.index)]!
    expect(fine.length).toBeGreaterThan(400)
    expect(twice).toEqual(full)
    expect(fewer![String(recording.tracks[0]!.index)]).toHaveLength(400)
    expect(Math.max(...fine)).toBe(Math.max(...tone))

    const res = await request.post('/api/mixing/tools/recording_spectrogram', {
      data: { recordingId: recording.id, track: recording.tracks[0]!.index },
    })
    expect(res.status(), await res.text()).toBe(200)
    expect(res.headers()['content-type']).toBe('image/png')
    const png = await res.body()
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')

    const spec = await (await request.get('/api/openapi.json')).json()
    const answers =
      spec.paths['/api/mixing/tools/recording_spectrogram'].post.responses[
        '200'
      ].content
    expect(Object.keys(answers)).toContain('image/png')
  })

  test("suggests gains against the ones it was recorded at and today's", async ({
    request,
  }) => {
    const gains = await tool<{
      recording: { id: string }
      channels: {
        track: number
        gainThenDb: number | null
        gainNowDb: number | null
        changeDb: number
        reason: string
      }[]
      summary: string[]
    }>(request, 'recording_gain_suggestions', { recordingId: recording.id })
    expect(gains.recording.id).toBe(recording.id)
    expect(gains.channels.length).toBeGreaterThan(0)
    const tone = gains.channels.find(
      (c) => c.track === recording.tracks[0]!.index,
    )
    expect(tone?.gainThenDb).not.toBeNull()
    expect(tone?.gainNowDb).not.toBeNull()
    // Its loud parts at -6 dBFS: above the -18…-12 target, so lower it.
    expect(tone?.changeDb).toBeLessThan(0)
    expect(gains.summary.length).toBeGreaterThan(0)
  })
})
