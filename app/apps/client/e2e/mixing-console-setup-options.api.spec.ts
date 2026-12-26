import { writeFileSync } from 'node:fs'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { clearStage } from './helpers/clear-stage'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The console setup's three options from AI Mixing (CH-339), on the practice
 * mixer's demo band (an X32): hostFx plans the vocal plate, vocal delay and
 * drum room on the computer (Host FX, CH-295), adds them when the setup is
 * applied and removes them on undo, the console's plate kept as the muted
 * fallback; houseTap switches the channels' pre-fader sends to the PA's bus
 * (from the room's speakers) to post-fader; gainsFrom tells a recording's
 * gain suggestions as manual steps and plans no gain.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface PlanText {
  key: string
  params?: Record<string, unknown>
}

interface HostFxPlan {
  slotId: string
  name: string
  replaces: number
  routing: { bus?: number; returnTo: unknown; stereo: boolean }
  effect: { effect: string; preset: string; params?: { bpm?: number } }
  added?: boolean
}

interface SetupPlan {
  setupId: string
  warnings: string[]
  manualSteps: string[]
  plan: {
    channels: { channel: number; name: string; postSends?: number[] }[]
    buses: { bus: number }[]
    fx: { slot: number; name: string; use: string; fallback?: boolean }[]
    hostFx: HostFxPlan[]
    houseBuses?: number[]
    gains?: {
      recording: { id: string } | null
      channels: { channel: number; changeDb: number }[]
    }
    warnings: PlanText[]
    manualSteps: PlanText[]
  }
}

/** The recording the gains test made: afterAll deletes it, also after a timeout. */
let recordingId: string | null = null
let roomId: string | null = null

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const plan = (request: APIRequestContext, options: object) =>
  tool<SetupPlan>(request, 'console_setup_plan', {
    reorder: false,
    verbose: true,
    ...options,
  })

const keys = (texts: PlanText[]) => texts.map((t) => t.key)

async function slotStates(
  request: APIRequestContext,
): Promise<Record<string, string>> {
  const status = await tool<{ slots: { slotId: string; state: string }[] }>(
    request,
    'host_fx_routing_status',
  )
  return Object.fromEntries(status.slots.map((s) => [s.slotId, s.state]))
}

async function removeAllSlots(request: APIRequestContext): Promise<void> {
  for (const slotId of Object.keys(await slotStates(request)))
    await tool(request, 'host_fx_routing_remove', { slotId })
}

async function readValue(
  request: APIRequestContext,
  address: string,
): Promise<unknown> {
  const [value] = await tool<{ value: unknown }[]>(
    request,
    'osc_get_parameter',
    { address: [address] },
  )
  return value?.value
}

/** A mono 24-bit WAV: `seconds` of a 1 kHz sine at `dbfs` peak. */
function toneWav(dbfs: number, seconds: number, rate = 48000) {
  const frames = rate * seconds
  const data = Buffer.alloc(frames * 3)
  const amp = 10 ** (dbfs / 20) * 0x7fffff
  for (let i = 0; i < frames; i++)
    data.writeIntLE(
      Math.round(amp * Math.sin((2 * Math.PI * 1000 * i) / rate)),
      i * 3,
      3,
    )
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

test.describe('Mixing: the console setup options hostFx, houseTap and gainsFrom', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await clearStage(request)
    await removeAllSlots(request)
  })

  test.afterAll(async ({ request }) => {
    await removeAllSlots(request)
    await request.post('/api/mixing/tools/recording_stop')
    if (recordingId)
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    if (roomId)
      await request.post('/api/mixing/tools/room_delete', {
        data: { roomId, confirm: true },
      })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('hostFx: the plate, delay and drum room go on the computer when applied, and come off on undo', async ({
    request,
  }) => {
    const setup = await plan(request, { hostFx: true, tempoBpm: 72 })
    const host = setup.plan.hostFx
    expect(host.map((h) => h.slotId)).toEqual([
      'vocal-plate',
      'tempo-delay',
      'drum-room',
    ])
    // Each takes over its console slot's FX bus and comes back in stereo on a free pair, from the top.
    expect(host.map((h) => h.routing.bus)).toEqual([13, 15, 14])
    expect(host.map((h) => h.routing.returnTo)).toEqual([31, 29, 27])
    expect(host.every((h) => h.routing.stereo)).toBe(true)
    expect(host.map((h) => h.effect.effect)).toEqual([
      'plate',
      'tempo-delay',
      'room',
    ])
    expect(host[1]?.effect.params?.bpm).toBe(72)
    // The console's plate stays as the muted fallback; the drum room's and delay's slots are spare.
    const fx = (slot: number) => setup.plan.fx.find((f) => f.slot === slot)
    expect(fx(1)).toMatchObject({ name: 'Bkp Plate', fallback: true })
    expect(fx(2)?.use).toBe('spare')
    expect(fx(3)?.use).toBe('spare')
    expect(keys(setup.plan.warnings)).toContain('setup.hostFxAdds')
    expect(keys(setup.plan.manualSteps)).toContain('setup.hostFxFallback')
    expect(setup.warnings.join('\n')).toContain('On the computer (Host FX)')

    const applied = await tool<{
      complete: boolean
      hostFx: { slotId: string; added: boolean; error?: string }[]
    }>(request, 'console_setup_apply', { setupId: setup.setupId })
    expect(applied.complete).toBe(true)
    expect(applied.hostFx).toEqual([
      { slotId: 'vocal-plate', name: 'Vocal Plate', added: true },
      { slotId: 'tempo-delay', name: 'Tempo Delay', added: true },
      { slotId: 'drum-room', name: 'Drum Room', added: true },
    ])
    expect(await slotStates(request)).toEqual({
      'vocal-plate': 'ok',
      'tempo-delay': 'ok',
      'drum-room': 'ok',
    })
    expect(await readValue(request, '/ch/31/config/name')).toBe('Vocal Plate')
    expect(await readValue(request, '/fxrtn/01/mix/on')).toBe(false)
    const saved = await tool<{ plan: { hostFx: HostFxPlan[] } }>(
      request,
      'console_setup_get',
      { setupId: setup.setupId },
    )
    expect(saved.plan.hostFx.every((h) => h.added)).toBe(true)

    const undone = await tool<{ status: string; hostFxRemoved: string[] }>(
      request,
      'console_setup_undo',
      { setupId: setup.setupId },
    )
    expect(undone.status).toBe('undone')
    expect(undone.hostFxRemoved).toEqual([
      'vocal-plate',
      'tempo-delay',
      'drum-room',
    ])
    expect(await slotStates(request)).toEqual({})
    expect(await readValue(request, '/ch/31/config/name')).toBe('')
  })

  test('houseTap: the sends to the PA bus go post-fader only when asked', async ({
    request,
  }) => {
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: `Console setup house ${Date.now()}`,
    })
    roomId = room.id
    await tool(request, 'room_set_speaker', {
      roomId,
      name: 'Main L',
      role: 'main-left',
      output: { kind: 'bus', number: 9 },
    })
    // The kick feeds the PA's bus 9 before its fader.
    await tool(request, 'osc_set_parameter', {
      params: [
        { address: '/ch/01/mix/09/on', value: true },
        { address: '/ch/01/mix/09/level', value: -10 },
        { address: '/ch/01/mix/09/type', value: 'PRE' },
      ],
    })

    const told = await plan(request, { roomId })
    expect(told.plan.houseBuses).toEqual([9])
    // Never a monitor mix or a subgroup on the PA's bus.
    expect(told.plan.buses.map((b) => b.bus)).not.toContain(9)
    expect(keys(told.plan.warnings)).toContain('setup.housePreFader')
    expect(keys(told.plan.manualSteps)).toContain('setup.houseTapStep')
    expect(told.plan.channels.some((c) => c.postSends)).toBe(false)

    const asked = await plan(request, { roomId, houseTap: 'POST' })
    expect(asked.plan.channels.find((c) => c.channel === 1)?.postSends).toEqual(
      [9],
    )
    const post = asked.plan.warnings.find((w) => w.key === 'setup.houseTapPost')
    expect(post?.params?.count).toBe(1)
    expect(asked.warnings.join('\n')).toContain('goes post-fader')

    const applied = await tool<{ complete: boolean }>(
      request,
      'console_setup_apply',
      { setupId: asked.setupId },
    )
    expect(applied.complete).toBe(true)
    expect(await readValue(request, '/ch/01/mix/09/type')).toBe('POST')
    // The level the PA had stays.
    expect(Number(await readValue(request, '/ch/01/mix/09/level'))).toBeCloseTo(
      -10,
      0,
    )

    await tool(request, 'console_setup_undo', { setupId: asked.setupId })
    expect(await readValue(request, '/ch/01/mix/09/type')).toBe('PRE')
  })

  test('gainsFrom: a recording suggests the gains as manual steps, and the setup plans none', async ({
    request,
  }) => {
    const started = await tool<{
      recording: { id: string; tracks: { index: number; channel: number }[] }
    }>(request, 'recording_start', {
      name: `Setup gains ${Date.now()}`,
      routing: 'apply',
    })
    recordingId = started.recording.id
    // The take's length: enough of the tone to read its peak.
    await new Promise((r) => setTimeout(r, 1500))
    await tool(request, 'recording_stop', { recordingId })
    // The first track: a tone peaking at -6 dBFS, above the -18…-12 target, so its gain goes down.
    const first = started.recording.tracks[0]
    expect(first).toBeTruthy()
    const files = await tool<{ tracks: { index: number; file: string }[] }>(
      request,
      'recording_files',
      { recordingId },
    )
    const file = files.tracks.find((t) => t.index === first?.index)?.file
    expect(file).toBeTruthy()
    writeFileSync(file as string, toneWav(-6, 2))
    const setup = await plan(request, { gainsFrom: recordingId })
    expect(setup.plan.gains?.recording?.id).toBe(recordingId)
    const tone = setup.plan.gains?.channels.find(
      (c) => c.channel === first?.channel,
    )
    expect(tone?.changeDb).toBeLessThan(0)
    const step = setup.plan.manualSteps.find((s) => s.key === 'setup.gainsFrom')
    expect(step, JSON.stringify(setup.plan.manualSteps)).toBeTruthy()
    expect(setup.manualSteps.join('\n')).toContain('The setup never sets gain')

    // Told, never written: the setup sets no preamp gain or trim.
    const saved = await tool<{ settings: { address: string }[] }>(
      request,
      'console_setup_get',
      { setupId: setup.setupId },
    )
    expect(saved.settings.length).toBeGreaterThan(0)
    expect(
      saved.settings.filter((x) => /headamp|preamp\/trim/.test(x.address)),
    ).toEqual([])
  })
})
