import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * A room measurement (CH-294) and Recordings (CH-292) never cross on the
 * console: a measurement's test routing is refused while a recording or the
 * playback runs, and a recording or the playback is refused while a
 * measurement's routing is on the console, each naming the other (409, said
 * in the person's language as `data.text`). On the practice mixer.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const ROOM_NAME = 'Measure recordings hall'
const MONITOR = { speakerId: 'monitor', stimulusChannel: 20 }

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
  let recordingId = ''

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: ROOM_NAME,
    })
    roomId = room.id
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

    await tool(request, 'recording_stop')
  })

  test('a recording or the playback is refused while a measurement routes the console, naming it; once put back, it records', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/test/measure-routing', {
      data: { roomId, ...MONITOR },
    })
    expect(res.status(), await res.text()).toBe(200)
    const { groupId } = (await res.json()).data as { groupId: string }
    expect(await stimulusName(request)).toBe('TEST SIG')

    const recording = await refused(
      request,
      '/api/mixing/tools/recording_start',
      { name: 'Refused take', routing: 'apply' },
    )
    expect(recording.error).toContain(`measurement in ${ROOM_NAME}`)
    expect(recording.data.text).toEqual({
      key: 'busy.measurementRouting',
      params: { room: ROOM_NAME },
    })
    const playback = await refused(
      request,
      '/api/mixing/tools/playback_start',
      { recordingId, only: [1, 2] },
    )
    expect(playback.data.text.key).toBe('busy.measurementRouting')

    const back = await request.post(
      '/api/mixing/test/measure-routing/restore',
      {
        data: { groupId },
      },
    )
    expect(back.status(), await back.text()).toBe(200)

    const take = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name: `After the measurement ${Date.now()}`, routing: 'apply' },
    )
    expect(take.status).toBe('recording')
    await tool(request, 'recording_stop')
    await tool(request, 'recording_delete', { recordingId: take.recording.id })
  })
})
