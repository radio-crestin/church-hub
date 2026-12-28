import { type APIRequestContext, expect, test } from '@playwright/test'

import { freePort } from './helpers/free-port'
import { levelsOverTime, recordMix } from './helpers/hear-mix'
import { runTool, tryTool } from './helpers/mixing-tool'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * What needs the console's outputs works while a virtual mixer's mix runs on
 * its card (CH-421): a recording played back through its channels, and a
 * speaker measured. The mix has the card open for its inputs alone; what plays
 * gets a stream of its own beside it, and what OBS hears goes on without a
 * gap. The other way round too: a mix that starts while a recording plays
 * hears the card. On the practice mixer, whose input 25 is the room's steady
 * hiss.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const HISS = 25
const CHANNEL = 20

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const mixRunsForS = async (request: APIRequestContext) => {
  const status = await runTool<{ running: boolean; uptimeS?: number }>(
    request,
    'broadcast_status',
  )
  return status.running ? (status.uptimeS ?? 0) : -1
}

const playedMs = async (request: APIRequestContext) =>
  (
    await runTool<{ playback: { positionMs: number } | null }>(
      request,
      'playback_status',
    )
  ).playback?.positionMs ?? -1

const play = async (
  request: APIRequestContext,
  recordingId: string,
  more: object = {},
) => {
  const { status } = await runTool<{ status: string }>(
    request,
    'playback_start',
    { recordingId, only: [1, 2, 3], ...more },
  )
  expect(status).toBe('playing')
}

test.describe('Mixing: playing to the console while the mix runs', () => {
  let port = 0
  let before: { config: Record<string, unknown> }
  let recordingId = ''
  let roomId = ''
  let setupId = ''

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)
    await runTool(request, 'broadcast_enable', { enabled: false })
    before = await runTool(request, 'broadcast_get')
    await runTool(request, 'broadcast_apply', {
      label: 'The hiss of the room',
      config: {
        ...before.config,
        channels: [{ name: 'Room', source: HISS, follow: 'alwaysOn' }],
        profiles: [],
        rules: { scenes: {}, modes: {} },
      },
    })
    port = await freePort()
    await runTool(request, 'broadcast_output', { target: 'obs', port })

    const room = await runTool<{ id: string }>(request, 'room_create', {
      name: 'Beside the mix spec hall',
      dimensions: { length: 8, width: 6, height: 3 },
    })
    roomId = room.id
    await runTool(request, 'room_set_mic_position', {
      roomId,
      name: 'Mix',
      position: { x: 3, y: 5, z: 1.2 },
      primary: true,
    })
    await runTool(request, 'room_set_speaker', {
      roomId,
      name: 'Fill',
      role: 'fill',
      position: { x: 1, y: 0.5, z: 2 },
      output: { kind: 'bus', number: 5 },
    })
    const saved = await runTool<{ setup: { id: string } }>(
      request,
      'capture_save_setup',
      {
        name: 'Beside the mix mic',
        mic: { name: 'Behringer ECM8000', needsPhantom: true },
        route: 'mixer',
        mixer: { input: HISS },
        computer: { inputDevice: 'practice' },
      },
    )
    setupId = saved.setup.id
  })

  test.afterAll(async ({ request }) => {
    await tryTool(request, 'playback_stop')
    await runTool(request, 'broadcast_enable', { enabled: false })
    await runTool(request, 'broadcast_output', { target: 'none' })
    await runTool(request, 'broadcast_apply', {
      label: 'As it was',
      config: before.config,
    })
    if (recordingId) await runTool(request, 'recording_delete', { recordingId })
    await runTool(request, 'room_delete', { roomId, confirm: true })
    await runTool(request, 'capture_remove_setup', { setupId })
    await resetPracticeMixer(request)
  })

  test('a recording plays and a speaker is swept, and OBS hears the mix without a gap', async ({
    request,
  }) => {
    test.setTimeout(90_000)
    await runTool(request, 'broadcast_enable', { enabled: true })
    await expect.poll(() => mixRunsForS(request)).toBeGreaterThanOrEqual(0)

    const { recording } = await runTool<{ recording: { id: string } }>(
      request,
      'recording_start',
      { name: 'Beside the mix', routing: 'apply' },
    )
    recordingId = recording.id
    // What is recorded: two seconds.
    await wait(2_000)
    await runTool(request, 'recording_stop')

    // OBS listens all along.
    const ranForS = await mixRunsForS(request)
    const since = Date.now()
    let done = false
    const heard = recordMix(port, () => done)

    await play(request, recordingId)
    await expect.poll(() => playedMs(request)).toBeGreaterThan(500)
    await runTool(request, 'playback_stop')

    // A measurement never raises a speaker's feed itself.
    const on = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          ['/bus/05/mix/on', true],
          ['/bus/05/mix/fader', -10],
        ].map(([param, value]) => ({
          target: { kind: 'console' },
          param,
          value,
        })),
      },
    })
    expect(on.ok(), await on.text()).toBe(true)
    const measured = await runTool<{
      results: { speakerId: string; ok: boolean }[]
    }>(request, 'measure_speakers', {
      roomId,
      setupId,
      micPositionId: 'mix',
      stimulus: { channel: CHANNEL, playbackChannel: CHANNEL },
      sweep: { durationS: 1 },
      muteOtherSources: true,
      userAgreed: true,
    })
    expect(measured.results).toMatchObject([{ speakerId: 'fill', ok: true }])

    done = true
    const levels = levelsOverTime(await heard)
    const usual = levels.toSorted((a, b) => a - b)[
      Math.floor(levels.length / 2)
    ] as number
    expect(usual).toBeGreaterThan(-60)
    expect(Math.min(...levels)).toBeGreaterThan(usual - 6)
    // The same run of the mix, not one started again.
    const passedS = (Date.now() - since) / 1_000
    expect(await mixRunsForS(request)).toBeGreaterThan(ranForS + passedS - 2)
  })

  test('a mix that starts while a recording plays hears the card', async ({
    request,
  }) => {
    await runTool(request, 'broadcast_enable', { enabled: false })
    await expect.poll(() => mixRunsForS(request)).toBe(-1)
    await play(request, recordingId, { loop: { startMs: 0, endMs: 1_500 } })
    await runTool(request, 'broadcast_enable', { enabled: true })
    await expect(async () => {
      const [level] = levelsOverTime(
        await recordMix(port, (frames) => frames >= 4_800),
      )
      expect(level).toBeGreaterThan(-60)
    }).toPass()
    // And the recording plays on.
    const at = await playedMs(request)
    expect(at).toBeGreaterThanOrEqual(0)
    await expect.poll(() => playedMs(request)).not.toBe(at)
  })
})
