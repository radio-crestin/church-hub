import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Room acoustics through the audio process (CH-294, AI Mixing's
 * measure_analyze, room_predict_acoustics and room_acoustics_map, served by
 * room-acoustics' `acoustics.*`): the golden "box" room's captures analysed
 * into results.json, a too-noisy capture marking the alignment unreliable,
 * the measurement linked to the room, and the room's acoustics predicted
 * from its dimensions. Needs the audio process (`bun run build:audio` in
 * app/apps/server).
 */

const GOLDEN = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'tauri',
  'crates',
  'room-acoustics',
  'tests',
  'golden',
  'data',
  'analyze',
)
const MEASUREMENT = '2026-12-18-acoustics-sweep'

const SPEAKERS = [
  { name: 'Left', role: 'main-left', position: { x: 1, y: 0.6, z: 1.2 } },
  { name: 'Right', role: 'main-right', position: { x: 3, y: 0.6, z: 1.2 } },
  { name: 'Sub', role: 'sub', position: { x: 0.5, y: 0.4, z: 0.3 } },
]
const MICS = [
  { name: 'MLP', position: { x: 2, y: 2.2, z: 1.2 }, primary: true },
  { name: 'Couch', position: { x: 1.6, y: 3.1, z: 1 } },
]
/** The golden captures: speaker, mic position, arrival (ms). */
const CAPTURES: [string, string, number][] = [
  ['left', 'mlp', 8.5],
  ['left', 'couch', 10.519],
  ['right', 'mlp', 8.5],
  ['sub', 'mlp', 16.714],
  ['sub', 'couch', 18.139],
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

async function refused(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<string> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(400)
  return (await res.json()).error as string
}

/** A session.json whose captures point at the golden WAVs, copied into the measurement folder. */
function writeSession(dir: string, roomId: string) {
  mkdirSync(dir, { recursive: true })
  const captures = CAPTURES.map(([speakerId, micPositionId, arrivalMs]) => {
    const ir = `box-${speakerId}-${micPositionId}.wav`
    copyFileSync(join(GOLDEN, ir), join(dir, ir))
    return {
      speakerId,
      micPositionId,
      dir,
      ir,
      recording: ir,
      sampleRate: 48_000,
      levelDbfs: -30,
      peakDbfs: -12,
      // Right was captured too close to the noise for its arrival to count.
      irSnrDb: { broadband: speakerId === 'right' ? 18 : 60, bands: {} },
      arrivalMs,
      polarity: { sign: 'normal', confidence: 0.9 },
      synchronized: true,
      simulated: false,
      warnings: [],
      date: '2026-12-18T10:00:00.000Z',
    }
  })
  writeFileSync(
    join(dir, 'session.json'),
    JSON.stringify({
      id: MEASUREMENT,
      roomId,
      setupId: 'spec-setup',
      micId: 'spec-mic',
      kind: 'sweep',
      createdAt: '2026-12-18T10:00:00.000Z',
      captures,
    }),
  )
}

interface Mode {
  freqHz: number
  label?: string
}

test.describe.configure({ mode: 'serial' })

test.describe('Mixing: room acoustics from the audio process', () => {
  const rooms: string[] = []
  let roomId = ''
  let dir = ''

  test.beforeAll(async ({ request }) => {
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Acoustics spec box',
      dimensions: { length: 5, width: 4, height: 2.6 },
    })
    roomId = room.id
    rooms.push(roomId)
    for (const mic of MICS) {
      await tool(request, 'room_set_mic_position', { roomId, ...mic })
    }
    for (const speaker of SPEAKERS) {
      await tool(request, 'room_set_speaker', { roomId, ...speaker })
    }
    const info = await (await request.get('/api/database/info')).json()
    dir = join(
      info.data.dataDir as string,
      'mixing',
      'rooms',
      roomId,
      'measurements',
      MEASUREMENT,
    )
  })

  test.afterAll(async ({ request }) => {
    for (const id of rooms) {
      await tool(request, 'room_delete', { roomId: id, confirm: true })
    }
  })

  test('a measurement with no captures is refused', async ({ request }) => {
    const error = await refused(request, 'measure_analyze', {
      roomId,
      measurementId: MEASUREMENT,
    })
    expect(error).toContain('No captures')
  })

  test('measure_analyze writes results.json, doubts a noisy alignment and links the measurement', async ({
    request,
  }) => {
    writeSession(dir, roomId)
    const analysed = await tool<{
      measurement: { id: string; kind: string; speakerIds: string[] }
      results: {
        speakers: Record<
          string,
          {
            suggestions: {
              peq: { freqHz: number; gainDb: number }[]
              delayMs: number
            }
            average: { freqs: unknown }
          }
        >
        alignment: {
          delays: Record<string, number>
          reliable: boolean
          unreliableBecause: string[]
        }
      }
    }>(request, 'measure_analyze', {
      roomId,
      measurementId: MEASUREMENT,
      title: 'Spec sweep',
    })
    const sub = analysed.results.speakers.sub?.suggestions
    expect(sub?.peq[0]?.freqHz).toBeCloseTo(35, 0)
    expect(sub?.peq[0]?.gainDb).toBeLessThan(0)
    expect(analysed.results.alignment.delays).toMatchObject({
      left: 0,
      right: 0,
    })
    expect(analysed.results.alignment.delays.sub).toBeCloseTo(2.6, 1)
    expect(analysed.results.alignment.reliable).toBe(false)
    expect(analysed.results.alignment.unreliableBecause.join(' ')).toContain(
      '18 dB IR peak-to-noise',
    )
    // The curves stay in results.json.
    expect(analysed.results.speakers.left?.average.freqs).toMatch(
      /values in results.json/,
    )
    expect(analysed.measurement).toMatchObject({
      id: MEASUREMENT,
      kind: 'sweep',
      title: 'Spec sweep',
    })
    expect(analysed.measurement.speakerIds.sort()).toEqual([
      'left',
      'right',
      'sub',
    ])

    const file = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'))
    expect(file.alignment.reliable).toBe(false)
    expect(file.speakers.left.average.freqs.length).toBeGreaterThan(64)

    const room = await tool<{ measurements: { id: string }[] }>(
      request,
      'room_get',
      { roomId },
    )
    expect(room.measurements.map((m) => m.id)).toContain(MEASUREMENT)

    const view = await tool<{
      analysed: boolean
      speakers: { speakerId: string; freqHz: number[] }[]
      alignment: { reliable: boolean; delaysMs: Record<string, number> }
    }>(request, 'measure_get_results', { roomId, measurementId: MEASUREMENT })
    expect(view.analysed).toBe(true)
    expect(view.speakers.map((s) => s.speakerId).sort()).toEqual([
      'left',
      'right',
      'sub',
    ])
    expect(view.alignment.reliable).toBe(false)
    expect(view.alignment.delaysMs.sub).toBeCloseTo(2.6, 1)
  })

  test('room_predict_acoustics predicts the box room’s modes and reflections', async ({
    request,
  }) => {
    const prediction = await tool<{
      modes: { total: number; lowest: Mode[] } | Mode[]
      speakers: Record<string, { reflections?: unknown[] }>
      placement: unknown[]
    }>(request, 'room_predict_acoustics', { roomId, picture: false })
    const modes = Array.isArray(prediction.modes)
      ? prediction.modes
      : prediction.modes.lowest
    const length1 = modes.find((m) => m.label === 'length mode 1')
    expect(length1?.freqHz).toBeCloseTo(34.3, 1)
    expect(Object.keys(prediction.speakers).sort()).toEqual([
      'left',
      'right',
      'sub',
    ])

    const all = await tool<{ modes: Mode[] }>(
      request,
      'room_predict_acoustics',
      { roomId, picture: false, allModes: true },
    )
    expect(Array.isArray(all.modes)).toBe(true)
    expect(all.modes.length).toBeGreaterThanOrEqual(modes.length)

    const picture = await request.post(
      '/api/mixing/tools/room_predict_acoustics',
      { data: { roomId } },
    )
    expect(picture.status(), await picture.text()).toBe(200)
    expect(picture.headers()['content-type']).toBe('image/png')
    expect((await picture.body()).subarray(1, 4).toString()).toBe('PNG')
  })

  test('room_acoustics_map gives the room view, also for an unsaved room', async ({
    request,
  }) => {
    const map = await tool<{ modes: Mode[]; view: { surfaces: unknown[] } }>(
      request,
      'room_acoustics_map',
      { roomId },
    )
    expect(map.view.surfaces.length).toBe(6)
    expect(map.modes.some((m) => Math.abs(m.freqHz - 34.3) < 0.2)).toBe(true)

    const unsaved = await tool<{ modes: Mode[] }>(
      request,
      'room_acoustics_map',
      {
        room: {
          name: 'Unsaved',
          dimensions: { length: 10, width: 4, height: 2.6 },
        },
      },
    )
    // Half the length, half the first length mode.
    expect(unsaved.modes.some((m) => Math.abs(m.freqHz - 17.15) < 0.2)).toBe(
      true,
    )
  })

  test('a room past 100 m, or a crossover with no band around it, is refused before it reaches the audio process', async ({
    request,
  }) => {
    expect(
      await refused(request, 'room_create', {
        name: 'Acoustics spec stadium',
        dimensions: { length: 5000, width: 40, height: 20 },
      }),
    ).toContain('length')
    const huge = { length: 1e6, width: 1e6, height: 1e6 }
    await refused(request, 'room_acoustics_map', {
      room: { name: 'Huge', dimensions: huge },
    })
    await refused(request, 'room_acoustics_map', {
      room: {
        name: 'Far',
        geometry: {
          surfaces: [
            {
              name: 'floor',
              points: [
                { x: 0, y: 0, z: 0 },
                { x: 1e6, y: 0, z: 0 },
                { x: 1e6, y: 1e6, z: 0 },
              ],
            },
          ],
          stats: { volumeM3: 1 },
        },
      },
    })
    const wide = await refused(request, 'room_set_geometry', {
      roomId,
      dryRun: true,
      floor: [
        { x: -70, y: 0 },
        { x: 70, y: 0 },
        { x: 70, y: 20 },
        { x: -70, y: 20 },
      ],
      ceiling: [
        {
          id: 'flat',
          name: 'flat',
          outline: [
            { x: -70, y: 0, z: 8 },
            { x: 70, y: 0, z: 8 },
            { x: 70, y: 20, z: 8 },
            { x: -70, y: 20, z: 8 },
          ],
        },
      ],
    })
    expect(wide).toContain('at most 100 m')

    expect(
      await refused(request, 'measure_analyze', {
        roomId,
        measurementId: MEASUREMENT,
        crossoverHz: 0.1,
      }),
    ).toContain('crossoverHz')
  })

  test('a room without dimensions or a model is refused', async ({
    request,
  }) => {
    const bare = await tool<{ id: string }>(request, 'room_create', {
      name: 'Acoustics spec bare',
    })
    rooms.push(bare.id)
    for (const name of ['room_predict_acoustics', 'room_acoustics_map']) {
      const error = await refused(request, name, { roomId: bare.id })
      expect(error).toContain('neither a 3D model nor dimensions')
    }
  })
})
