import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Host FX routing (CH-295): the console routing that carries a slot's audio
 * to this computer's effects and back. On the practice mixer (an X32): an
 * insert on ch 1 and a send from bus 5 returning on ch 31-32 move whole card
 * blocks with passthrough; applying is one change set that undo puts back;
 * status tells when the console lost the routing; removing puts back what
 * the slot overwrote; the latency ping (on the fake audio engine) loops the
 * return and always restores it. A viewer plans and reads, never applies.
 * On an XR18 emulator: a send picks a free USB send and switches the return
 * channel to its USB return.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface Plan {
  slotId: string
  changes: { address: string; value: string | number }[]
  engine: { inputs: number[]; outputs: number[]; passthrough: number[] }
  conflicts: unknown[]
}

interface Applied {
  slotId: string
  groupId: string
  applied: { groupId: string }[]
  skipped: unknown[]
  complete: boolean
}

interface SlotStatus {
  slotId: string
  state: 'ok' | 'lost' | 'unknown'
  differs: { address: string }[]
  /** Message keys with params (plan.* in the app's mixing translations). */
  problems: { key: string; params?: Record<string, unknown> }[]
  pingLeft: boolean
}

const INSERT = { kind: 'insert', channel: 1, name: 'Vox Comp' }
const SEND = {
  kind: 'send',
  bus: 5,
  returnTo: 31,
  stereo: true,
  name: 'Vocal Plate',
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

/** What the console has now at these addresses, as it names the values. */
async function values(
  request: APIRequestContext,
  addresses: string[],
): Promise<Record<string, unknown>> {
  const read = await tool<{ address: string; value: unknown }[]>(
    request,
    'osc_get_parameter',
    { address: addresses },
  )
  return Object.fromEntries(read.map((r) => [r.address, r.value]))
}

async function slotStatus(
  request: APIRequestContext,
  slotId: string,
): Promise<SlotStatus> {
  const status = await tool<{ slots: SlotStatus[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  const slot = status.slots.find((s) => s.slotId === slotId)
  expect(slot, `slot ${slotId} is saved`).toBeTruthy()
  return slot as SlotStatus
}

async function removeAll(request: APIRequestContext): Promise<void> {
  const status = await tool<{ slots: SlotStatus[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  for (const slot of status.slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

/** A request from this computer with no credentials: view rights only. */
function viewer() {
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

const ROUTING = [
  '/config/routing/CARD/1-8',
  '/config/routing/IN/1-8',
  '/config/routing/CARD/17-24',
  '/config/routing/CARD/25-32',
  '/config/routing/IN/25-32',
  '/outputs/main/05/src',
  '/ch/01/mix/on',
  '/ch/31/config/name',
]

test.describe('Mixing: Host FX routing on the practice mixer (X32)', () => {
  let original: Record<string, unknown>

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await removeAll(request)
    original = await values(request, ROUTING)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test('plans an insert and a send in card blocks of 8, with passthrough', async () => {
    const view = await viewer()
    try {
      const insert = await tool<Plan>(view, 'host_fx_routing_plan', INSERT)
      expect(insert.slotId).toBe('vox-comp')
      expect(insert.engine).toEqual({
        inputs: [1],
        outputs: [1],
        passthrough: [2, 3, 4, 5, 6, 7, 8],
      })
      expect(insert.changes).toContainEqual(
        expect.objectContaining({
          address: '/config/routing/IN/1-8',
          value: 'CARD1-8',
        }),
      )

      const send = await tool<Plan>(view, 'host_fx_routing_plan', SEND)
      // Bus 5 already plays on XLR output 5, which card block 17-24 carries.
      expect(send.engine).toEqual({
        inputs: [21],
        outputs: [31, 32],
        passthrough: [25, 26, 27, 28, 29, 30],
      })
      const addresses = send.changes.map((c) => c.address)
      expect(addresses).toContain('/config/routing/CARD/25-32')
      expect(addresses).toContain('/config/routing/IN/25-32')
      expect(send.conflicts).toEqual([])
    } finally {
      await view.dispose()
    }
  })

  test('a viewer reads the status but never applies, removes or pings', async () => {
    const view = await viewer()
    try {
      await tool(view, 'host_fx_routing_status', {})
      await tool(view, 'host_fx_routing_apply', INSERT, 403)
      await tool(view, 'host_fx_routing_remove', { slotId: 'vox-comp' }, 403)
      await tool(view, 'host_fx_ping_routing', { slotId: 'vox-comp' }, 403)
    } finally {
      await view.dispose()
    }
  })

  test('applying is one change set, and undoing it puts the console back', async ({
    request,
  }) => {
    const applied = await tool<Applied>(
      request,
      'host_fx_routing_apply',
      INSERT,
    )
    expect(applied.complete).toBe(true)
    expect(applied.applied.length).toBeGreaterThan(0)
    expect(
      (await values(request, ['/config/routing/IN/1-8']))[
        '/config/routing/IN/1-8'
      ],
    ).toBe('CARD1-8')

    const log = await request.get('/api/mixing/changes?limit=50')
    const changes = (await log.json()).data.changes as {
      groupId: string
      reason: string
    }[]
    const group = changes.filter((c) => c.groupId === applied.groupId)
    expect(group).toHaveLength(applied.applied.length)
    expect(group[0]?.reason).toBe('Host FX: Vox Comp routing')
    expect((await slotStatus(request, 'vox-comp')).state).toBe('ok')

    const undo = await request.post(
      `/api/mixing/changes/groups/${applied.groupId}/undo`,
      { data: {} },
    )
    expect(undo.status(), await undo.text()).toBe(200)
    expect(
      (await values(request, ['/config/routing/IN/1-8']))[
        '/config/routing/IN/1-8'
      ],
    ).toBe(original['/config/routing/IN/1-8'])
    expect((await slotStatus(request, 'vox-comp')).state).toBe('lost')
  })

  test('status tells when the console lost a slot, and applying again brings it back', async ({
    request,
  }) => {
    await tool<Applied>(request, 'host_fx_routing_apply', INSERT)
    const send = await tool<Applied>(request, 'host_fx_routing_apply', SEND)
    expect(send.complete).toBe(true)
    expect((await slotStatus(request, 'vocal-plate')).state).toBe('ok')

    // A scene load (here: someone in the app) puts the return block back on its inputs.
    const res = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          {
            target: { kind: 'console' },
            param: '/config/routing/IN/25-32',
            value: 'AN25-32',
          },
        ],
      },
    })
    expect(res.status(), await res.text()).toBe(200)
    const lost = await slotStatus(request, 'vocal-plate')
    expect(lost.state).toBe('lost')
    expect(lost.differs.map((d) => d.address)).toEqual([
      '/config/routing/IN/25-32',
    ])
    expect(lost.problems[0]).toMatchObject({
      key: 'problem.value',
      params: { address: '/config/routing/IN/25-32' },
    })
    expect((await slotStatus(request, 'vox-comp')).state).toBe('ok')

    await tool<Applied>(request, 'host_fx_routing_apply', SEND)
    expect((await slotStatus(request, 'vocal-plate')).state).toBe('ok')
  })

  test('the latency ping measures on the fake engine and puts the loop back', async ({
    request,
  }) => {
    const before = await values(request, ROUTING)
    const plan = await tool<{ changes: { address: string }[] }>(
      request,
      'host_fx_ping_routing',
      { slotId: 'vox-comp', action: 'plan' },
    )
    expect(plan.changes.map((c) => c.address)).toEqual([
      '/ch/01/mix/on',
      '/config/routing/CARD/1-8',
    ])

    const ping = await tool<{
      latency: { ms: number }
      ping: { engineWrites: number; engineReads: number }
    }>(request, 'host_fx_ping_routing', { slotId: 'vox-comp', action: 'run' })
    expect(ping.latency.ms).toBe(4.1)
    expect(ping.ping).toEqual({ engineWrites: 1, engineReads: 1 })
    expect(await values(request, ROUTING)).toEqual(before)
    const slot = await slotStatus(request, 'vox-comp')
    expect(slot.state).toBe('ok')
    expect(slot.pingLeft).toBe(false)
  })

  test('removing puts back every value the slots overwrote', async ({
    request,
  }) => {
    const removed = await tool<{ complete: boolean; groupId: string }>(
      request,
      'host_fx_routing_remove',
      { slotId: 'vocal-plate' },
    )
    expect(removed.complete).toBe(true)
    await tool(request, 'host_fx_routing_remove', { slotId: 'vox-comp' })
    expect(await values(request, ROUTING)).toEqual(original)
    const status = await tool<{ slots: unknown[] }>(
      request,
      'host_fx_routing_status',
      {},
    )
    expect(status.slots).toEqual([])
  })
})

test.describe('Mixing: Host FX routing on an X Air (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/03/config/name', 'Pastor')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('a send takes a free USB send and switches the return channel to its USB return', async ({
    request,
  }) => {
    const send = {
      kind: 'send',
      bus: 1,
      returnTo: 15,
      stereo: true,
      name: 'Host Plate',
    }
    const plan = await tool<Plan>(request, 'host_fx_routing_plan', send)
    expect(plan.engine.outputs).toEqual([15, 16])
    expect(plan.engine.inputs).toHaveLength(1)
    const usb = plan.engine.inputs[0] as number
    // Never the named channel's send (In 3 → Ch 3 'Pastor').
    expect(usb).not.toBe(3)

    const applied = await tool<Applied>(request, 'host_fx_routing_apply', send)
    expect(applied.complete).toBe(true)
    const now = await values(request, [
      '/ch/15/preamp/rtnsw',
      '/ch/16/preamp/rtnsw',
      `/routing/usb/${String(usb).padStart(2, '0')}/src`,
    ])
    expect(now['/ch/15/preamp/rtnsw']).toBe(true)
    expect(now['/ch/16/preamp/rtnsw']).toBe(true)
    expect((await slotStatus(request, 'host-plate')).state).toBe('ok')

    await tool(request, 'host_fx_routing_remove', { slotId: 'host-plate' })
    const back = await values(request, [
      '/ch/15/preamp/rtnsw',
      '/ch/16/preamp/rtnsw',
    ])
    expect(back['/ch/15/preamp/rtnsw']).toBe(false)
    expect(back['/ch/16/preamp/rtnsw']).toBe(false)
  })
  test("a send plans around a monitor's USB send, never taking it", async ({
    request,
  }) => {
    const monitor = await tool<{ usbChannels: number[] }>(
      request,
      'monitor_routing_apply',
      { mix: { kind: 'bus', number: 2 } },
    )
    const held = monitor.usbChannels[0] as number
    try {
      const send = {
        kind: 'send',
        bus: 1,
        returnTo: 15,
        stereo: true,
        name: 'Host Plate',
      }
      const plan = await tool<Plan>(request, 'host_fx_routing_plan', send)
      expect(plan.engine.inputs).toHaveLength(1)
      expect(plan.engine.inputs[0]).not.toBe(held)
      expect(plan.conflicts).toEqual([])

      // Naming the monitor's send is refused.
      const res = await request.post('/api/mixing/tools/host_fx_routing_plan', {
        data: { ...send, usbSend: held },
      })
      expect(res.status()).toBe(400)
    } finally {
      await tool(request, 'monitor_routing_release', {
        mix: { kind: 'bus', number: 2 },
      })
    }
  })
})
