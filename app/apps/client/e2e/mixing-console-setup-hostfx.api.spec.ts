import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * A console setup (CH-291) around Host FX (CH-295). On the practice mixer
 * (an X32): the channels a send slot plays its effect back on are not
 * inputs, so a re-patch in stage order never moves them or plans a vocal's
 * EQ and monitor sends on them, and applying and undoing the setup leaves
 * the slots working. On an X Air (XR18 emulator): a channel with an insert
 * keeps its input (the effect sits on that strip), so the setup says why it
 * keeps the order, and the insert still works after it is applied.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface PlanText {
  key: string
  params?: Record<string, unknown>
}

interface SetupPlan {
  setupId: string
  plan: {
    channels: { channel: number; fromChannel: number; name: string }[]
    warnings: PlanText[]
  }
}

interface SlotStatus {
  slotId: string
  state: 'ok' | 'lost' | 'unknown'
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function slotStates(
  request: APIRequestContext,
): Promise<Record<string, string>> {
  const status = await tool<{ slots: SlotStatus[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  return Object.fromEntries(status.slots.map((s) => [s.slotId, s.state]))
}

async function removeAll(request: APIRequestContext): Promise<void> {
  const status = await tool<{ slots: SlotStatus[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  for (const slot of status.slots)
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
}

const planInStageOrder = (request: APIRequestContext) =>
  tool<SetupPlan>(request, 'console_setup_plan', {
    reorder: true,
    verbose: true,
  })

test.describe('Mixing: a console setup around Host FX on the practice mixer (X32)', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await removeAll(request)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test("a send's return channels are not inputs, and the slots work after Apply and Undo", async ({
    request,
  }) => {
    await tool(request, 'host_fx_routing_apply', {
      kind: 'insert',
      channel: 13,
      name: 'Vox Comp',
    })
    await tool(request, 'host_fx_routing_apply', {
      kind: 'send',
      bus: 5,
      returnTo: 31,
      stereo: true,
      name: 'Vocal Plate',
    })
    expect(await slotStates(request)).toEqual({
      'vox-comp': 'ok',
      'vocal-plate': 'ok',
    })

    const setup = await planInStageOrder(request)
    const planned = setup.plan.channels
    // The returns are left where the slot put them, and planned as nothing.
    expect(planned.map((c) => c.fromChannel)).not.toContain(31)
    expect(planned.map((c) => c.fromChannel)).not.toContain(32)
    expect(planned.map((c) => c.channel)).not.toContain(31)
    expect(planned.map((c) => c.channel)).not.toContain(32)
    // The inputs still go in stage order: the insert is on the input's socket, so it moves with it.
    expect(planned.find((c) => c.name === 'Lead Vox')?.channel).not.toBe(13)

    const applied = await tool<{ complete: boolean }>(
      request,
      'console_setup_apply',
      { setupId: setup.setupId },
    )
    expect(applied.complete).toBe(true)
    expect(await slotStates(request)).toEqual({
      'vox-comp': 'ok',
      'vocal-plate': 'ok',
    })
    const names = await tool<{ address: string; value: unknown }[]>(
      request,
      'osc_get_parameter',
      { address: ['/ch/31/config/name', '/ch/32/config/name'] },
    )
    expect(names.map((n) => n.value)).toEqual(['Vocal Plate', 'Vocal Plate'])

    await tool(request, 'console_setup_undo', { setupId: setup.setupId })
    expect(await slotStates(request)).toEqual({
      'vox-comp': 'ok',
      'vocal-plate': 'ok',
    })
  })
})

test.describe('Mixing: a console setup around Host FX on an X Air (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/01/config/name', 'Lead Vox')
    emulator.mixer.send('/ch/02/config/name', 'Kick')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await removeAll(request)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('a channel with an insert keeps its input, the plan says why, and the insert works after Apply and Undo', async ({
    request,
  }) => {
    await tool(request, 'host_fx_routing_apply', {
      kind: 'insert',
      channel: 1,
      name: 'Vox Comp',
    })
    expect(await slotStates(request)).toEqual({ 'vox-comp': 'ok' })

    const setup = await planInStageOrder(request)
    // Stage order would put the kick first and the vocal after it.
    for (const c of setup.plan.channels) expect(c.channel).toBe(c.fromChannel)
    const kept = setup.plan.warnings.find(
      (w) => w.key === 'setup.heldKeepsOrder',
    )
    expect(kept, JSON.stringify(setup.plan.warnings)).toBeTruthy()
    expect(JSON.stringify(kept?.params)).toContain('Vox Comp')

    // The emulator reads some X Air effect parameters back differently, so
    // only what the setup wrote on the strips is checked here, not `complete`.
    const applied = await tool<{
      failed: unknown
      unverified: string[]
    }>(request, 'console_setup_apply', { setupId: setup.setupId })
    expect(applied.failed).toBeNull()
    expect(applied.unverified.filter((a) => !a.startsWith('/fx/'))).toEqual([])
    expect(await slotStates(request)).toEqual({ 'vox-comp': 'ok' })

    // Undo puts the effects back (their types first) and leaves the insert's routing to it.
    await tool(request, 'console_setup_undo', { setupId: setup.setupId })
    expect(await slotStates(request)).toEqual({ 'vox-comp': 'ok' })
  })
})
