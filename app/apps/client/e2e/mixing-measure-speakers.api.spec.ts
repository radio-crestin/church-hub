import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * Measuring speakers (CH-294, AI Mixing's measure_speakers) on the practice
 * mixer: for each speaker the console routed so only it plays, a probe and
 * a sweep played and recorded on the practice card (measure.sweep), the
 * routing put back exactly; the captures saved in session.json and
 * analysed (acoustics.analyze deconvolves the recordings). The practice
 * card's outputs go nowhere and its inputs play a band, so the results are
 * checked for their shape, not their values. Needs the audio process
 * (`bun run build:audio` in app/apps/server).
 */

type Value = boolean | number | string

const MEASUREMENT = '2026-12-18-speakers-sweep'
const SETUP = 'Spec mic on the practice card'

/** What the routing touches: the stimulus channel, both buses, the main and every channel's mute. */
const ADDRESSES = [
  '/ch/20/config/name',
  '/ch/20/mix/fader',
  '/ch/20/mix/on',
  '/ch/20/mix/st',
  '/ch/20/mix/pan',
  ...Array.from(
    { length: 16 },
    (_, i) => `/ch/20/mix/${String(i + 1).padStart(2, '0')}/on`,
  ),
  '/ch/20/mix/05/level',
  '/ch/20/mix/07/level',
  ...[5, 7].flatMap((bus) =>
    ['eq/on', 'dyn/on', 'insert/on', 'mix/on', 'mix/fader'].map(
      (tail) => `/bus/0${bus}/${tail}`,
    ),
  ),
  '/main/st/mix/on',
  '/main/st/eq/on',
  ...Array.from(
    { length: 32 },
    (_, i) => `/ch/${String(i + 1).padStart(2, '0')}/mix/on`,
  ),
]

async function tool<T = unknown>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

/** Sets console values as a person in the app does. */
async function write(request: APIRequestContext, values: [string, Value][]) {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: values.map(([param, value]) => ({
        target: { kind: 'console' },
        param,
        value,
      })),
    },
  })
  expect(res.status(), await res.text()).toBe(200)
}

async function read(request: APIRequestContext): Promise<Value[]> {
  const values = await tool<{ value: Value }[]>(request, 'osc_get_parameter', {
    address: ADDRESSES,
  })
  return values.map((v) => v.value)
}

interface Capture {
  speakerId: string
  micPositionId: string
  recording: string
  sweep: { durationS: number; levelDbfs: number; silenceS: number }
  sampleRate: number
  routing?: { bus?: number }
  sharedWith?: string
}

test.describe('Mixing: measuring speakers on the practice mixer', () => {
  test.describe.configure({ mode: 'serial' })

  let roomId = ''
  let setupId = ''

  test.beforeAll(async ({ request }) => {
    expect(
      (await (await connectFreshPracticeMixer(request)).json()).data.state,
    ).toBe('connected')
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Measure speakers spec hall',
      dimensions: { length: 8, width: 6, height: 3 },
    })
    roomId = room.id
    await tool(request, 'room_set_mic_position', {
      roomId,
      name: 'Mix',
      position: { x: 3, y: 5, z: 1.2 },
      primary: true,
    })
    for (const [name, bus, x] of [
      ['Fill L', 5, 1],
      ['Fill R', 7, 5],
    ] as const) {
      await tool(request, 'room_set_speaker', {
        roomId,
        name,
        role: 'fill',
        position: { x, y: 0.5, z: 2 },
        output: { kind: 'bus', number: bus },
      })
    }
    // A third speaker on Fill L's bus: measured with it, not on its own.
    await tool(request, 'room_set_speaker', {
      roomId,
      name: 'Fill L2',
      role: 'fill',
      position: { x: 1, y: 3, z: 2 },
      output: { kind: 'bus', number: 5 },
    })
    const saved = await tool<{ setup: { id: string } }>(
      request,
      'capture_save_setup',
      {
        name: SETUP,
        mic: { name: 'Behringer ECM8000', needsPhantom: true },
        route: 'mixer',
        // The practice card's input 25 plays the room's tone: the quietest.
        mixer: { input: 25 },
        computer: { inputDevice: 'practice' },
      },
    )
    setupId = saved.setup.id
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'room_delete', { roomId, confirm: true })
    await tool(request, 'capture_remove_setup', { setupId })
    // The practice mixer's demo band again for the next spec.
    await resetPracticeMixer(request)
  })

  test('refused without the user’s agreement or the stimulus channel', async ({
    request,
  }) => {
    const base = { roomId, setupId, micPositionId: 'mix' }
    const unagreed = await request.post('/api/mixing/tools/measure_speakers', {
      data: base,
    })
    expect(unagreed.status()).toBe(400)
    expect((await unagreed.json()).error).toContain('userAgreed')
    const unrouted = await request.post('/api/mixing/tools/measure_speakers', {
      data: { ...base, userAgreed: true },
    })
    expect(unrouted.status()).toBe(400)
    expect((await unrouted.json()).error).toContain('stimulus.channel')
  })

  test('one measurement at a time, its room kept, and a cancelled one stops its sweep and puts the routing back', async ({
    request,
    baseURL,
  }) => {
    await write(request, [
      ['/bus/05/mix/on', true],
      ['/bus/07/mix/on', true],
      ['/bus/05/mix/fader', -10],
      ['/bus/07/mix/fader', -10],
    ])
    const before = await read(request)
    const input = {
      roomId,
      setupId,
      micPositionId: 'mix',
      measurementId: '2026-12-18-cancelled-sweep',
      speakerIds: ['fill-l', 'fill-r'],
      stimulus: { channel: 20, playbackChannel: 20 },
      sweep: { durationS: 30 },
      muteOtherSources: true,
      userAgreed: true,
    }
    const running = async () =>
      (
        await tool<{ measurement: { running: { roomId: string } | null } }>(
          request,
          'capture_get_setup',
          { setupId },
        )
      ).measurement.running
    // The app's own request, cancelled as a closed tab or a stopped agent does.
    const cookie = (await request.storageState()).cookies
      .map((c) => `${c.name}=${c.value}`)
      .join('; ')
    const cancel = new AbortController()
    const first = fetch(`${baseURL}/api/mixing/tools/measure_speakers`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: cancel.signal,
    }).catch((error: Error) => error.name)
    await expect.poll(running).toMatchObject({ roomId })

    const second = await request.post('/api/mixing/tools/measure_speakers', {
      data: { ...input, measurementId: '2026-12-18-second' },
    })
    expect(second.status()).toBe(409)
    expect((await second.json()).error).toContain('A measurement is running')
    const deleted = await request.post('/api/mixing/tools/room_delete', {
      data: { roomId, confirm: true },
    })
    expect(deleted.status()).toBe(409)
    expect((await deleted.json()).error).toContain('being measured')

    // Well into the first speaker's 30 s sweep (after the probe).
    await new Promise((resolve) => setTimeout(resolve, 8000))
    cancel.abort()
    expect(await first).toBe('AbortError')
    // Stopped at once: neither the rest of the sweep nor the second speaker plays.
    await expect.poll(running, { timeout: 8000, intervals: [250] }).toBeNull()
    expect(await read(request)).toEqual(before)
    const state = await tool<{ measurement: { leftRouting: unknown } }>(
      request,
      'capture_get_setup',
      { setupId },
    )
    expect(state.measurement.leftRouting).toBeNull()
  })

  test('each speaker swept with only it routed, the routing put back, the captures analysed', async ({
    request,
  }) => {
    // Its probes and sweeps alone play for 20 s, in real time.
    test.setTimeout(90_000)
    // The fills' buses on: a measurement never raises a speaker feed itself.
    await write(request, [
      ['/bus/05/mix/on', true],
      ['/bus/07/mix/on', true],
      ['/bus/05/mix/fader', -10],
      ['/bus/07/mix/fader', -10],
    ])
    const before = await read(request)
    const measured = await tool<{
      measurementId: string
      folder: string
      device: string
      results: {
        speakerId: string
        ok: boolean
        error?: string
        peakDbfs?: number
        playedDbfs?: number
        sharedWith?: string
        routing?: { routing: { bus?: number } }
      }[]
    }>(request, 'measure_speakers', {
      roomId,
      setupId,
      micPositionId: 'mix',
      measurementId: MEASUREMENT,
      stimulus: { channel: 20, playbackChannel: 20 },
      sweep: { durationS: 1 },
      muteOtherSources: true,
      userAgreed: true,
    })
    expect(measured.device).toBe('practice')
    expect(
      measured.results.map((r) => [r.speakerId, r.ok, r.error ?? null]),
    ).toEqual([
      ['fill-l', true, null],
      ['fill-r', true, null],
      ['fill-l2', true, null],
    ])
    const [left, right, shared] = measured.results
    expect(left?.routing?.routing.bus).toBe(5)
    expect(right?.routing?.routing.bus).toBe(7)
    expect(left?.playedDbfs).toBeLessThanOrEqual(-10)
    expect(shared?.sharedWith).toBe('fill-l')
    // Every value the routing wrote is back.
    expect(await read(request)).toEqual(before)

    const session = JSON.parse(
      readFileSync(join(measured.folder, 'session.json'), 'utf8'),
    ) as { kind: string; setupId: string; captures: Capture[] }
    expect(session).toMatchObject({ kind: 'sweep', setupId })
    expect(session.captures.map((c) => c.speakerId)).toEqual([
      'fill-l',
      'fill-r',
      'fill-l2',
    ])
    for (const capture of session.captures) {
      expect(capture.micPositionId).toBe('mix')
      expect(capture.sampleRate).toBe(48_000)
      expect(capture.sweep.durationS).toBe(1)
      // The room's decay: 1.5 × its predicted RT60, at least 3 s.
      expect(capture.sweep.silenceS).toBeGreaterThanOrEqual(3)
      expect(capture.recording).toMatch(/^captures\/fill-[lr]__mix\.wav$/)
      expect(existsSync(join(measured.folder, capture.recording))).toBe(true)
    }
    expect(session.captures[2]?.sharedWith).toBe('fill-l')
    expect(session.captures[2]?.recording).toBe(session.captures[0]?.recording)
    expect(
      existsSync(join(measured.folder, 'captures', 'fill-l__mix-probe.wav')),
    ).toBe(false)

    const analysed = await tool<{
      measurement: { id: string; speakerIds: string[] }
      results: {
        speakers: Record<string, { suggestions?: object; positions?: object }>
        alignment?: object
      }
    }>(request, 'measure_analyze', { roomId, measurementId: MEASUREMENT })
    expect(analysed.measurement.id).toBe(MEASUREMENT)
    expect(analysed.measurement.speakerIds.sort()).toEqual([
      'fill-l',
      'fill-l2',
      'fill-r',
    ])
    expect(Object.keys(analysed.results.speakers).sort()).toEqual([
      'fill-l',
      'fill-l2',
      'fill-r',
    ])
    expect(analysed.results.speakers['fill-l']?.suggestions).toBeDefined()

    const view = await tool<{
      analysed: boolean
      speakers: { speakerId: string; freqHz: number[]; measuredDb: number[] }[]
    }>(request, 'measure_get_results', { roomId, measurementId: MEASUREMENT })
    expect(view.analysed).toBe(true)
    for (const speaker of view.speakers) {
      expect(speaker.freqHz.length).toBeGreaterThan(10)
      expect(speaker.measuredDb.length).toBe(speaker.freqHz.length)
    }
  })
})
