import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * measure_speakers' dry run (CH-339, AI Mixing's `simulate`): with no
 * console and no sound card, each speaker's impulse response is synthesised
 * from the room (its distance to the mic and the card's latency, the walls'
 * first reflections, the predicted RT60, the mic's noise), several takes
 * averaged (`repeats`), and written to the measurement for measure_analyze,
 * which reads back the arrivals and polarity it was built with. Needs the
 * audio process (`bun run build:audio` in app/apps/server) for the RT60
 * prediction and the analysis.
 */

const MEASUREMENT = '2026-12-19-simulated-sweep'

interface Simulation {
  distanceM: number
  arrivalMs: number
  polarity: 1 | -1
  reflections: number
}

interface Outcome {
  speakerId: string
  ok: boolean
  error?: string
  simulation?: Simulation
}

interface Measured {
  measurementId: string
  folder: string
  simulated: boolean
  pauseEngine?: string
  level: { repeats: number }
  device?: string
  results: Outcome[]
}

interface Capture {
  speakerId: string
  ir?: string
  recording?: string
  simulated: boolean
  repeats?: number
}

interface Analysed {
  measurement: { id: string; title: string }
  results: {
    speakers: Record<string, { arrivalMs: number; polarity: { sign: string } }>
  }
}

async function tool<T = unknown>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, {
    data: input,
    timeout: 120_000,
  })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function refused(
  request: APIRequestContext,
  input: object,
): Promise<string> {
  const res = await request.post('/api/mixing/tools/measure_speakers', {
    data: input,
  })
  expect(res.status(), await res.text()).toBe(400)
  return (await res.json()).error as string
}

test.describe('Mixing: a simulated room measurement', () => {
  test.describe.configure({ mode: 'serial' })

  let roomId = ''
  let setupId = ''

  test.beforeAll(async ({ request }) => {
    // No console: a dry run needs none.
    await request.post('/api/mixing/disconnect')
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Simulated measurement hall',
      dimensions: { length: 12, width: 8, height: 4 },
    })
    roomId = room.id
    await tool(request, 'room_set_mic_position', {
      roomId,
      name: 'Mix',
      position: { x: 4, y: 8, z: 1.2 },
      primary: true,
    })
    for (const [name, role, bus, x] of [
      ['Main L', 'main-left', 5, 1],
      ['Main R', 'main-right', 7, 7],
    ] as const) {
      await tool(request, 'room_set_speaker', {
        roomId,
        name,
        role,
        position: { x, y: 0.5, z: 2.5 },
        output: { kind: 'bus', number: bus },
      })
    }
    const saved = await tool<{ setup: { id: string } }>(
      request,
      'capture_save_setup',
      {
        name: 'Simulated measurement mic',
        mic: { name: 'Dayton EMM-6', needsPhantom: true },
        route: 'usb-interface',
        computer: { inputDevice: 'No such card', inputChannel: 1 },
      },
    )
    setupId = saved.setup.id
  })

  test.afterAll(async ({ request }) => {
    if (roomId) await tool(request, 'room_delete', { roomId, confirm: true })
    if (setupId) await tool(request, 'capture_remove_setup', { setupId })
  })

  test('simulation overrides are checked before anything runs', async ({
    request,
  }) => {
    const base = { roomId, setupId, micPositionId: 'mix' }
    expect(
      await refused(request, {
        ...base,
        simulate: true,
        simulateOverrides: { 'main-c': { polarity: -1 } },
      }),
    ).toContain('main-c')
    expect(
      await refused(request, {
        ...base,
        userAgreed: true,
        simulateOverrides: { 'main-l': { polarity: -1 } },
      }),
    ).toContain('pass simulate')
    // An unknown field is a mistake, not a no-op.
    expect(
      await refused(request, { ...base, simulate: { latency: 5 } }),
    ).toBeTruthy()
  })

  test('synthesises every speaker from the room, averages the takes, and the analysis reads back what it was built with', async ({
    request,
  }) => {
    const measured = await tool<Measured>(request, 'measure_speakers', {
      roomId,
      setupId,
      micPositionId: 'mix',
      measurementId: MEASUREMENT,
      repeats: 2,
      simulate: { noiseDbfs: -80 },
      simulateOverrides: { 'main-r': { extraDelayMs: 6, polarity: -1 } },
      pauseEngine: true,
    })
    expect(measured.pauseEngine).toContain('nothing was paused')
    expect(measured).toMatchObject({
      measurementId: MEASUREMENT,
      simulated: true,
      level: { repeats: 2 },
    })
    expect(measured.device).toBeUndefined()
    const byId = new Map(measured.results.map((r) => [r.speakerId, r]))
    const left = byId.get('main-l')?.simulation
    const right = byId.get('main-r')?.simulation
    expect(byId.get('main-l')?.ok, byId.get('main-l')?.error).toBe(true)
    expect(byId.get('main-r')?.ok, byId.get('main-r')?.error).toBe(true)
    // Both stand 3 m to the side of the mic and 7.5 m in front of it: the same distance.
    expect(left?.distanceM).toBeCloseTo(right?.distanceM ?? 0, 3)
    expect(left).toMatchObject({ polarity: 1, reflections: 6 })
    expect(right).toMatchObject({ polarity: -1, reflections: 6 })
    expect((right?.arrivalMs ?? 0) - (left?.arrivalMs ?? 0)).toBeCloseTo(6, 3)

    const session = JSON.parse(
      readFileSync(join(measured.folder, 'session.json'), 'utf8'),
    ) as { captures: Capture[] }
    expect(session.captures).toHaveLength(2)
    for (const capture of session.captures) {
      expect(capture).toMatchObject({ simulated: true, repeats: 2 })
      expect(capture.recording).toBeUndefined()
      expect(existsSync(join(measured.folder, capture.ir ?? ''))).toBe(true)
    }

    const analysed = await tool<Analysed>(request, 'measure_analyze', {
      roomId,
      measurementId: MEASUREMENT,
    })
    expect(analysed.measurement.title).toContain('(simulated)')
    const results = analysed.results.speakers
    expect(results['main-l']?.arrivalMs).toBeGreaterThan(
      (left?.arrivalMs ?? 0) - 1,
    )
    expect(results['main-l']?.arrivalMs).toBeLessThan(
      (left?.arrivalMs ?? 0) + 1,
    )
    expect(results['main-r']?.arrivalMs).toBeGreaterThan(
      (right?.arrivalMs ?? 0) - 1,
    )
    expect(results['main-r']?.arrivalMs).toBeLessThan(
      (right?.arrivalMs ?? 0) + 1,
    )
    expect(results['main-l']?.polarity.sign).toBe('normal')
    expect(results['main-r']?.polarity.sign).toBe('inverted')
  })
})
