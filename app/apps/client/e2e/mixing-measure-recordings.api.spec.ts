import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * A room measurement (CH-294) and Recordings (CH-292) never cross on the
 * console: a measurement is refused while a recording or the playback runs,
 * and a recording or the playback is refused while a measurement runs, each
 * naming the other (409, said in the person's language as `data.text`). A
 * test routing an interrupted measurement left refuses no recording: the
 * recording puts it back first. On the practice mixer; the sweep needs the
 * audio process (`bun run build:audio` in app/apps/server).
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const ROOM_NAME = 'Measure recordings hall'
const MONITOR = { speakerId: 'monitor', stimulusChannel: 20 }
const SETUP = 'Measure recordings spec mic'

interface Refusal {
  error: string
  data: { text: { key: string; params?: Record<string, unknown> } }
}

async function tool<T>(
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
  path: string,
  input: object,
): Promise<Refusal> {
  const res = await request.post(path, { data: input })
  expect(res.status(), `${path}: ${await res.text()}`).toBe(409)
  return (await res.json()) as Refusal
}

async function stimulusName(request: APIRequestContext): Promise<string> {
  const [value] = await tool<{ value: string }[]>(
    request,
    'osc_get_parameter',
    { address: ['/ch/20/config/name'] },
  )
  return value?.value ?? ''
}

test.describe('Mixing: a measurement and Recordings refuse each other', () => {
  let roomId = ''
  let setupId = ''
  let recordingId = ''
  const measurement = () => ({
    roomId,
    setupId,
    micPositionId: 'mix',
    speakerIds: ['fill'],
    stimulus: { channel: 20, playbackChannel: 20 },
    sweep: { durationS: 30 },
    muteOtherSources: true,
    userAgreed: true,
  })

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: ROOM_NAME,
      dimensions: { length: 8, width: 6, height: 3 },
    })
    roomId = room.id
    await tool(request, 'room_set_mic_position', {
      roomId,
      name: 'Mix',
      position: { x: 3, y: 5, z: 1.2 },
      primary: true,
    })
    await tool(request, 'room_set_speaker', {
      roomId,
      name: 'Fill',
      role: 'fill',
      position: { x: 1, y: 0.5, z: 2 },
      output: { kind: 'bus', number: 7 },
    })
    await tool(request, 'room_set_speaker', {
      roomId,
      name: 'Monitor',
      role: 'monitor',
      output: {
        kind: 'bus',
        number: 5,
        physical: { port: 'local', number: 9 },
      },
    })
    const saved = await tool<{ setup: { id: string } }>(
      request,
      'capture_save_setup',
      {
        name: SETUP,
        mic: { name: 'Behringer ECM8000', needsPhantom: true },
        route: 'mixer',
        mixer: { input: 25 },
        computer: { inputDevice: 'practice' },
      },
    )
    setupId = saved.setup.id
    // The fill's bus on: a measurement never raises a speaker feed itself.
    const on = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          ['/bus/07/mix/on', true],
          ['/bus/07/mix/fader', -10],
        ].map(([param, value]) => ({
          target: { kind: 'console' },
          param,
          value,
        })),
      },
    })
    expect(on.status(), await on.text()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/playback_stop')
    await request.post('/api/mixing/tools/recording_stop')
    if (recordingId) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
    await request.post('/api/mixing/tools/room_delete', {
      data: { roomId, confirm: true },
    })
    await request.post('/api/mixing/tools/capture_remove_setup', {
      data: { setupId },
    })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await resetPracticeMixer(request)
    await request.post('/api/mixing/disconnect')
  })

  test('a measurement is refused while a recording runs, naming it', async ({
    request,
  }) => {
    const name = `Measure guard ${Date.now()}`
    const started = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name, routing: 'apply' },
    )
    expect(started.status).toBe('recording')
    recordingId = started.recording.id
    const before = await stimulusName(request)

    const whileRecording = await refused(
      request,
      '/api/mixing/test/measure-routing',
      { roomId, ...MONITOR },
    )
    expect(whileRecording.error).toContain(`"${name}" is recording`)
    expect(whileRecording.data.text).toEqual({
      key: 'busy.recording',
      params: { name },
    })
    // Nothing of the test routing was written.
    expect(await stimulusName(request)).toBe(before)
    const sweep = await refused(request, '/api/mixing/tools/measure_speakers', {
      ...measurement(),
      measurementId: '2026-12-18-refused-while-recording',
    })
    expect(sweep.data.text).toEqual({ key: 'busy.recording', params: { name } })

    await tool(request, 'recording_stop')
  })

  test('a recording or the playback is refused while a measurement runs, naming it; once it ends, it records', async ({
    request,
    baseURL,
  }) => {
    const running = async () =>
      (
        await tool<{ measurement: { running: { roomId: string } | null } }>(
          request,
          'capture_get_setup',
          { setupId },
        )
      ).measurement.running
    const cookie = (await request.storageState()).cookies
      .map((c) => `${c.name}=${c.value}`)
      .join('; ')
    const cancel = new AbortController()
    const sweep = fetch(`${baseURL}/api/mixing/tools/measure_speakers`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...measurement(),
        measurementId: '2026-12-18-measure-recordings',
      }),
      signal: cancel.signal,
    }).catch((error: Error) => error.name)
    await expect.poll(running).toMatchObject({ roomId })

    const recording = await refused(
      request,
      '/api/mixing/tools/recording_start',
      { name: 'Refused take', routing: 'apply' },
    )
    expect(recording.error).toContain(`measurement in ${ROOM_NAME} is running`)
    expect(recording.data.text).toEqual({
      key: 'busy.measurement',
      params: { room: ROOM_NAME },
    })
    const playback = await refused(
      request,
      '/api/mixing/tools/playback_start',
      { recordingId, only: [1, 2] },
    )
    expect(playback.data.text).toEqual({
      key: 'busy.measurement',
      params: { room: ROOM_NAME },
    })

    cancel.abort()
    expect(await sweep).toBe('AbortError')
    await expect.poll(running, { timeout: 8000, intervals: [250] }).toBeNull()

    const take = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name: `After the measurement ${Date.now()}`, routing: 'apply' },
    )
    expect(take.status).toBe('recording')
    await tool(request, 'recording_stop')
    await tool(request, 'recording_delete', { recordingId: take.recording.id })
  })

  test('a test routing an interrupted measurement left refuses no recording: the recording puts it back first', async ({
    request,
  }) => {
    const before = await stimulusName(request)
    // The routing as a measurement stopped mid-sweep leaves it.
    const res = await request.post('/api/mixing/test/measure-routing', {
      data: { roomId, ...MONITOR },
    })
    expect(res.status(), await res.text()).toBe(200)
    expect(await stimulusName(request)).toBe('TEST SIG')

    const take = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name: `Over a leftover ${Date.now()}`, routing: 'apply' },
    )
    expect(take.status).toBe('recording')
    expect(await stimulusName(request)).toBe(before)
    const setup = await tool<{ measurement: { leftRouting: unknown } }>(
      request,
      'capture_get_setup',
      { setupId },
    )
    expect(setup.measurement.leftRouting).toBeNull()
    await tool(request, 'recording_stop')
    await tool(request, 'recording_delete', { recordingId: take.recording.id })
  })
})
