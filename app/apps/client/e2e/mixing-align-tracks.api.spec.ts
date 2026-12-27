import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { replaceTakeFile } from './helpers/replace-take-file'

/**
 * align_tracks on the practice mixer: two tracks of one recording replaced by
 * the same noise, B 1.5 ms (72 samples) later and upside down, as a kick's
 * outside mic against its inside one. It finds the gap and the polarity, plans
 * B's polarity and A's delay, writes nothing without the user's agreement,
 * applies them as one change set and one undo takes them back.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).data as T
}

const RATE = 48000
const LAG = 72

/** A mono 24-bit WAV of these samples (-1..1). */
function wav(samples: Float64Array) {
  const data = Buffer.alloc(samples.length * 3)
  samples.forEach((s, i) => {
    data.writeIntLE(Math.round(s * 0x7fffff), i * 3, 3)
  })
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVE', 8)
  head.write('fmt ', 12)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(RATE, 24)
  head.writeUInt32LE(RATE * 3, 28)
  head.writeUInt16LE(3, 32)
  head.writeUInt16LE(24, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

/** Two seconds of noise at about -12 dBFS, the same every run. */
function noise() {
  let seed = 7
  const out = new Float64Array(RATE * 2)
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    out[i] = (seed / 2 ** 31 - 0.5) * 0.5
  }
  return out
}

interface Recording {
  id: string
  tracks: { index: number; channels: number[]; name: string }[]
}

interface Planned {
  target: { kind: string; number: number }
  param: string
  value: boolean | number
}

interface AlignResult {
  delayMs: number
  inverted: boolean
  correlation: number
  advice: string
  plan: { changes: Planned[]; manual: string[] }
  applied?: { groupId: string; applied: unknown[] }
}

const pad = (n: number) => String(n).padStart(2, '0')

async function read(request: APIRequestContext, addresses: string[]) {
  const values = await tool<{ value: unknown }[]>(
    request,
    'osc_get_parameter',
    { address: addresses },
  )
  return values.map((v) => v.value)
}

test.describe('Mixing: align_tracks', () => {
  let recording: Recording
  let a: Recording['tracks'][number]
  let b: Recording['tracks'][number]

  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    const started = await tool<{ recording: Recording }>(
      request,
      'recording_start',
      { name: 'Kick in and out', routing: 'apply' },
    )
    recording = started.recording
    // The take's length.
    await new Promise((r) => setTimeout(r, 500))
    await tool(request, 'recording_stop', { recordingId: recording.id })
    const files = await tool<{ tracks: { index: number; file: string }[] }>(
      request,
      'recording_files',
      { recordingId: recording.id },
    )
    ;[a, b] = recording.tracks.filter((t) => t.channels.length === 1)
    const source = noise()
    const late = source.map((_, i) => -(source[i - LAG] ?? 0))
    replaceTakeFile(
      files.tracks.find((t) => t.index === a.index)!.file,
      wav(source),
    )
    replaceTakeFile(
      files.tracks.find((t) => t.index === b.index)!.file,
      wav(late),
    )
  })

  test.afterAll(async ({ request }) => {
    if (recording) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId: recording.id },
      })
    }
    await request.post('/api/mixing/disconnect')
  })

  test('finds B 1.5 ms late and upside down, and plans the fix', async ({
    request,
  }) => {
    const found = await tool<AlignResult>(request, 'align_tracks', {
      recordingId: recording.id,
      trackA: a.index,
      trackB: b.index,
      toMs: 1500,
    })
    expect(found.delayMs).toBe(1.5)
    expect(found.inverted).toBe(true)
    expect(found.correlation).toBeGreaterThan(0.95)
    expect(found.advice).toContain('delay')
    expect(found.advice).toContain('Opposite polarity')
    const [chA, chB] = [a.channels[0], b.channels[0]]
    expect(found.plan.changes).toEqual([
      expect.objectContaining({
        target: { kind: 'channel', number: chB },
        param: 'preamp/invert',
        value: true,
      }),
      expect.objectContaining({
        target: { kind: 'channel', number: chA },
        param: 'delay/on',
        value: true,
      }),
      expect.objectContaining({
        target: { kind: 'channel', number: chA },
        param: 'delay/time',
        value: 1.5,
      }),
    ])
    expect(found.plan.manual).toEqual([])
  })

  test('refuses what it cannot read, and writes nothing without agreement', async ({
    request,
  }) => {
    await tool(
      request,
      'align_tracks',
      { recordingId: recording.id, trackA: a.index, trackB: a.index },
      400,
    )
    await tool(
      request,
      'align_tracks',
      { recordingId: recording.id, trackA: a.index, trackB: 99 },
      400,
    )
    const short = await request.post('/api/mixing/tools/align_tracks', {
      data: {
        recordingId: recording.id,
        trackA: a.index,
        trackB: b.index,
        toMs: 50,
      },
    })
    expect(short.status()).toBe(400)
    expect(await short.text()).toContain('Too short')
    await tool(
      request,
      'align_tracks',
      {
        recordingId: recording.id,
        trackA: a.index,
        trackB: b.index,
        apply: true,
      },
      400,
    )
    const [chA, chB] = [a.channels[0], b.channels[0]]
    expect(
      await read(request, [
        `/ch/${pad(chB)}/preamp/invert`,
        `/ch/${pad(chA)}/delay/on`,
      ]),
    ).toEqual([false, false])
  })

  test('applies as one change set, and one undo takes it back', async ({
    request,
  }) => {
    const [chA, chB] = [a.channels[0], b.channels[0]]
    const addresses = [
      `/ch/${pad(chB)}/preamp/invert`,
      `/ch/${pad(chA)}/delay/on`,
      `/ch/${pad(chA)}/delay/time`,
    ]
    const before = await read(request, addresses)
    const done = await tool<AlignResult>(request, 'align_tracks', {
      recordingId: recording.id,
      trackA: a.index,
      trackB: b.index,
      toMs: 1500,
      apply: true,
      userAgreed: true,
    })
    expect(done.applied?.applied).toHaveLength(3)
    const after = await read(request, addresses)
    expect(after[0]).toBe(true)
    expect(after[1]).toBe(true)
    expect(after[2]).toBeCloseTo(1.5, 1)

    await tool(request, 'osc_undo_change', { groupId: done.applied?.groupId })
    expect(await read(request, addresses)).toEqual(before)
  })
})
