import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Host FX's guards (CH-295 review): installed plug-ins stay out of the
 * engine while they are off (the rest of the chain runs, and the slot says
 * so), however the chain gets there (an edit, a connect, a song recall); edits
 * of one slot at once each keep the others'; a song recall can be undone; when
 * the audio process dies the slots run again, with tries that back off; and
 * routing applies at once never take the same USB send. On the fake audio
 * engine (a plug-in there is never installed) and the practice mixer, then an
 * XR18 emulator.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const SLOT = { kind: 'insert', channel: 1, name: 'Guard Chain' }
const SLOT_ID = 'guard-chain'
const PLUGIN = 'vst3:0123456789ABCDEF0123456789ABCDEF'

interface LiveEffect {
  id: string
  effect: string
  bypass: boolean
  params?: Record<string, number | string>
  plugin?: { state: string } | null
}

interface LiveSlot {
  slotId: string
  running: boolean
  pluginsOff: string[]
  chain: LiveEffect[]
}

interface Live {
  engine: {
    state: string
    recovery: { state: string; attempt: number; max: number } | null
  }
  slots: LiveSlot[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).data as T
}

const live = (request: APIRequestContext) =>
  tool<Live>(request, 'host_fx_slots', {})

async function slot(request: APIRequestContext): Promise<LiveSlot> {
  const found = (await live(request)).slots.find((s) => s.slotId === SLOT_ID)
  expect(found, 'the slot is saved').toBeTruthy()
  return found as LiveSlot
}

async function removeAll(request: APIRequestContext): Promise<void> {
  const status = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  for (const s of status.slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: s.slotId })
  }
}

test.describe('Mixing: Host FX guards on the fake engine', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await removeAll(request)
    await tool(request, 'host_fx_routing_apply', SLOT)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test('edits at once each keep the others', async ({ request }) => {
    const effects = ['plate', 'hall', 'vocal-opto', 'de-esser']
    await Promise.all(
      effects.map((effect) =>
        tool(request, 'host_fx_add', { slotId: SLOT_ID, effect }),
      ),
    )
    const added = (await slot(request)).chain.map((e) => e.effect)
    expect(added.sort()).toEqual([...effects].sort())

    await Promise.all([
      tool(request, 'host_fx_set', {
        slotId: SLOT_ID,
        effectId: 'plate',
        params: { decay: 2.4 },
      }),
      tool(request, 'host_fx_set', {
        slotId: SLOT_ID,
        effectId: 'hall',
        bypass: true,
      }),
      tool(request, 'host_fx_remove', {
        slotId: SLOT_ID,
        effectId: 'de-esser',
      }),
    ])
    const { chain, running } = await slot(request)
    expect(running).toBe(true)
    expect(chain.map((e) => e.id).sort()).toEqual(
      ['hall', 'plate', 'vocal-opto'].sort(),
    )
    expect(chain.find((e) => e.id === 'plate')?.params?.decay).toBe(2.4)
    expect(chain.find((e) => e.id === 'hall')?.bypass).toBe(true)

    await tool(request, 'host_fx_remove', { slotId: SLOT_ID, effectId: 'hall' })
    await tool(request, 'host_fx_remove', {
      slotId: SLOT_ID,
      effectId: 'vocal-opto',
    })
  })

  test('installed plug-ins stay out of the engine while they are off', async ({
    request,
  }) => {
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
    const added = await tool<{ effectId: string }>(request, 'host_fx_add', {
      slotId: SLOT_ID,
      effect: PLUGIN,
    })
    const pluginId = added.effectId
    const on = await slot(request)
    expect(on.pluginsOff).toEqual([])
    // The engine has it (the fake never has it installed).
    expect(on.chain.find((e) => e.id === pluginId)?.plugin?.state).toBe(
      'not installed',
    )

    // Turned off: the running chain drops it, the plate runs on.
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    const off = await slot(request)
    expect(off.running).toBe(true)
    expect(off.pluginsOff).toEqual([pluginId])
    expect(off.chain.map((e) => e.id)).toEqual(['plate', pluginId])
    expect(off.chain.find((e) => e.id === pluginId)?.plugin?.state).toBe('off')
    // Its parameters need it running: refused while plug-ins are off.
    await tool(
      request,
      'host_fx_set',
      { slotId: SLOT_ID, effectId: pluginId, params: { 0: 0.5 } },
      400,
    )

    // A connect runs the saved chain without it too.
    const back = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await back.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await expect
      .poll(
        async () =>
          (await slot(request)).chain.find((e) => e.id === pluginId)?.plugin
            ?.state,
      )
      .toBe('off')

    // On again: the engine takes it back.
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
    expect(
      (await slot(request)).chain.find((e) => e.id === pluginId)?.plugin?.state,
    ).toBe('not installed')
  })

  test('a recall skips plug-ins while they are off, and is undone', async ({
    request,
  }) => {
    const created = await request.post('/api/songs', {
      data: {
        title: 'Host FX guard song',
        slides: [{ content: 'Guard verse', sortOrder: 0, label: 'V1' }],
      },
    })
    expect(created.ok()).toBe(true)
    const songId = (await created.json()).data.id as number
    await tool(request, 'song_save_host_fx', { songId, slotIds: [SLOT_ID] })
    const saved = (await slot(request)).chain.map((e) => e.id)

    // Another chain now: the plate only, its decay changed.
    const pluginId = saved.find((id) => id !== 'plate') as string
    await tool(request, 'host_fx_remove', {
      slotId: SLOT_ID,
      effectId: pluginId,
    })
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 5 },
    })
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })

    const recalled = await tool<{ recalled: string[]; undoId: string }>(
      request,
      'song_recall_host_fx',
      { songId },
    )
    expect(recalled.recalled).toEqual([SLOT_ID])
    expect(recalled.undoId).toBeTruthy()
    const after = await slot(request)
    expect(after.chain.map((e) => e.id)).toEqual(saved)
    expect(after.pluginsOff).toEqual([pluginId])
    expect(after.chain.find((e) => e.id === pluginId)?.plugin?.state).toBe(
      'off',
    )
    expect(after.chain.find((e) => e.id === 'plate')?.params?.decay).toBe(2.4)

    const undone = await tool<{ restored: string[] }>(
      request,
      'song_recall_host_fx',
      { undo: recalled.undoId },
    )
    expect(undone.restored).toEqual([SLOT_ID])
    const before = await slot(request)
    expect(before.chain.map((e) => e.id)).toEqual(['plate'])
    expect(before.chain[0]?.params?.decay).toBe(5)
    expect(before.pluginsOff).toEqual([])
    // Once.
    await tool(request, 'song_recall_host_fx', { undo: recalled.undoId }, 400)
    await tool(request, 'song_save_host_fx', { songId, forget: true })
  })

  test('the slots run again after the audio process died', async ({
    request,
  }) => {
    expect((await slot(request)).running).toBe(true)
    // It dies, and the first try to run the slots again fails too.
    const killed = await request.post('/api/mixing/test/hostfx-engine-exit', {
      data: { failRestarts: 1 },
    })
    expect(killed.ok()).toBe(true)
    const dead = await live(request)
    expect(dead.engine.state).toBe('stopped')
    expect(dead.engine.recovery).toMatchObject({
      state: 'restarting',
      attempt: 1,
    })
    await expect
      .poll(async () => (await live(request)).engine.recovery?.attempt)
      .toBe(2)
    await expect
      .poll(async () => (await slot(request)).running, { timeout: 15_000 })
      .toBe(true)
    const back = await live(request)
    expect(back.engine.recovery).toBeNull()
    expect(back.engine.state).toBe('running')
  })
})

test.describe('Mixing: Host FX routing applies at once on an XR18', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
    await removeAll(request)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await tool(request, 'monitor_routing_release', {
      mix: { kind: 'bus', number: 2 },
    })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('two sends and a monitor at once each take their own USB send', async ({
    request,
  }) => {
    const [plate, hall, monitor] = await Promise.all([
      tool<{ engine: { inputs: number[] } }>(request, 'host_fx_routing_apply', {
        kind: 'send',
        bus: 1,
        returnTo: 15,
        stereo: true,
        name: 'Host Plate',
      }),
      tool<{ engine: { inputs: number[] } }>(request, 'host_fx_routing_apply', {
        kind: 'send',
        bus: 3,
        returnTo: 11,
        stereo: true,
        name: 'Host Hall',
      }),
      tool<{ usbChannels: number[] }>(request, 'monitor_routing_apply', {
        mix: { kind: 'bus', number: 2 },
      }),
    ])
    const taken = [
      ...plate.engine.inputs,
      ...hall.engine.inputs,
      ...monitor.usbChannels,
    ]
    expect(new Set(taken).size).toBe(taken.length)
    const status = await tool<{ slots: { slotId: string; state: string }[] }>(
      request,
      'host_fx_routing_status',
      {},
    )
    expect(status.slots.map((s) => s.state)).toEqual(['ok', 'ok'])
  })
})
