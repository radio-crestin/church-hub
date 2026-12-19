import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Host FX writes in the change log (CH-295, for CH-325): on the fake audio
 * engine and the practice mixer, every Host FX write an agent or a person
 * makes is logged on the virtual mixer with the value it replaced, and
 * Undo puts it back exactly: a built-in parameter, a bypass, an effect taken
 * out (the whole chain), a virtual mixer configuration's switch as one
 * group. A value moved since is refused unless forced. "Back to here" puts
 * the console and Host FX back together, as one group.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const SLOT = { kind: 'insert', channel: 2, name: 'Undo Chain' }
const SLOT_ID = 'undo-chain'

interface ChainEffect {
  id: string
  effect: string
  bypass: boolean
  params: Record<string, number>
}

interface Change {
  id: number
  groupId: string
  source: string
  change: {
    target: { kind: string; slot?: string; effect?: string; label?: string }
    param: string
    value: unknown
  }
  before: unknown
  after: unknown
  undoneBy: number | null
  mixer: { kind: string; id: string; name: string | null } | null
}

interface UndoResult {
  undone: Change[]
  refused: { changeId: number; reason: string }[]
  failed: unknown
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

async function chainOf(request: APIRequestContext): Promise<ChainEffect[]> {
  const { slots } = await tool<{
    slots: { slotId: string; chain: ChainEffect[] }[]
  }>(request, 'host_fx_slots', {})
  const slot = slots.find((s) => s.slotId === SLOT_ID)
  expect(slot, 'the slot is routed').toBeTruthy()
  return slot?.chain ?? []
}

/** The newest Host FX changes, newest first. */
async function hostFxChanges(request: APIRequestContext): Promise<Change[]> {
  const res = await request.get('/api/mixing/changes?limit=50')
  expect(res.ok(), await res.text()).toBe(true)
  const { changes } = (await res.json()).data as { changes: Change[] }
  return changes.filter((c) => c.change.target.kind === 'hostfx')
}

async function undo(
  request: APIRequestContext,
  path: string,
  status = 200,
  force = false,
): Promise<UndoResult> {
  const res = await request.post(`/api/mixing/changes/${path}/undo`, {
    data: { force },
  })
  expect(res.status(), await res.text()).toBe(status)
  return (await res.json()).data as UndoResult
}

async function setLevel(
  request: APIRequestContext,
  number: number,
  value: number,
) {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: [{ target: { kind: 'channel', number }, param: 'level', value }],
    },
  })
  expect(res.ok(), await res.text()).toBe(true)
}

async function levelOf(request: APIRequestContext, number: number) {
  const res = await request.get('/api/mixing/state')
  const { channels } = (await res.json()).data as {
    channels: { level: number }[]
  }
  return channels[number - 1]?.level as number
}

async function removeRouting(request: APIRequestContext): Promise<void> {
  const { slots } = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  for (const slot of slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

test.describe('Mixing: Host FX changes are logged and undone', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await removeRouting(request)
    await tool(request, 'host_fx_routing_apply', SLOT)
    await tool(request, 'host_fx_add', {
      slotId: SLOT_ID,
      effect: 'plate',
      preset: 'Lead vocal',
    })
  })

  test.afterAll(async ({ request }) => {
    await removeRouting(request)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test('a parameter set by the tool is in Changes on the virtual mixer, and Undo reads back the old value', async ({
    request,
  }) => {
    const [plate] = await chainOf(request)
    const was = plate?.params.decay as number
    expect(was).toBe(1.8)

    const set = await tool<{ mixer: unknown }>(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 3.2 },
    })
    // The result names the mixer, as the console's tools do (CH-324).
    expect(set.mixer).toEqual({
      kind: 'virtual',
      id: 'virtual',
      name: 'Virtual mixer',
    })
    const [logged] = await hostFxChanges(request)
    expect(logged).toMatchObject({
      source: 'operator',
      change: {
        target: { kind: 'hostfx', slot: SLOT_ID, effect: 'plate' },
        param: 'param/decay',
        value: 3.2,
      },
      before: was,
      after: 3.2,
      undoneBy: null,
      mixer: { kind: 'virtual', id: 'virtual', name: 'Virtual mixer' },
    })
    expect(logged?.change.target.label).toBe('Undo Chain · Vocal Plate')
    const filtered = await request.get('/api/mixing/changes?mixer=virtual')
    const virtual = (await filtered.json()).data.changes as Change[]
    expect(virtual.map((c) => c.id)).toContain(logged?.id)

    const result = await undo(request, String(logged?.id))
    expect(result.refused).toEqual([])
    expect(result.undone).toEqual([
      expect.objectContaining({
        source: 'undo',
        before: 3.2,
        after: was,
        mixer: expect.objectContaining({ kind: 'virtual' }),
      }),
    ])
    expect((await chainOf(request))[0]?.params.decay).toBe(was)
    const [undoneNow] = (await hostFxChanges(request)).filter(
      (c) => c.id === logged?.id,
    )
    expect(undoneNow?.undoneBy).toBe(result.undone[0]?.id)
  })

  test('a bypass and an effect taken out come back exactly', async ({
    request,
  }) => {
    await tool(request, 'host_fx_add', {
      slotId: SLOT_ID,
      effect: 'vocal-opto',
    })
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { predelay: 55 },
      bypass: true,
    })
    const before = await chainOf(request)
    const [bypass, predelay] = (await hostFxChanges(request)).slice(0, 2)
    // One tool call, one group: each value with the one it replaced.
    expect(bypass?.groupId).toBe(predelay?.groupId)
    expect([bypass?.change.param, predelay?.change.param].sort()).toEqual([
      'bypass',
      'param/predelay',
    ])

    await tool(request, 'host_fx_remove', {
      slotId: SLOT_ID,
      effectId: 'plate',
    })
    const [removed] = await hostFxChanges(request)
    expect(removed?.change.param).toBe('chain')
    expect(removed?.change.target.effect).toBeUndefined()
    expect((await chainOf(request)).map((e) => e.id)).toEqual(['vocal-opto'])

    await undo(request, String(removed?.id))
    expect(await chainOf(request)).toEqual(before)

    // The whole group of the set: bypass off and the pre-delay back.
    await undo(request, `groups/${bypass?.groupId}`)
    const plate = (await chainOf(request)).find((e) => e.id === 'plate')
    expect(plate?.bypass).toBe(false)
    expect(plate?.params.predelay).not.toBe(55)
  })

  test('a value moved since is refused, unless forced', async ({ request }) => {
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 2.2 },
    })
    const [first] = await hostFxChanges(request)
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 4 },
    })
    const refused = await undo(request, String(first?.id), 409)
    expect(refused.refused).toEqual([
      expect.objectContaining({ changeId: first?.id, reason: 'changed_since' }),
    ])
    expect((await chainOf(request))[0]?.params.decay).toBe(4)

    await undo(request, String(first?.id), 200, true)
    expect((await chainOf(request))[0]?.params.decay).toBe(first?.before)
  })

  test("a virtual mixer configuration's switch is one group in Changes, undone at once", async ({
    request,
  }) => {
    const base = '/api/mixing/mixers/virtual/configurations'
    const before = await chainOf(request)
    const saved = await request.post(base, { data: { name: 'Undo test' } })
    expect(saved.status(), await saved.text()).toBe(201)
    const configId = (await saved.json()).data.configuration.id as number
    try {
      await tool(request, 'host_fx_remove', {
        slotId: SLOT_ID,
        effectId: 'vocal-opto',
      })
      const switched = await request.post(`${base}/${configId}/apply`, {
        data: {},
      })
      expect(switched.status(), await switched.text()).toBe(200)
      const { groupId } = (await switched.json()).data as { groupId: string }
      expect(groupId).toBeTruthy()
      expect(await chainOf(request)).toEqual(before)

      const [logged] = await hostFxChanges(request)
      expect(logged).toMatchObject({
        groupId,
        change: { param: 'chain' },
        mixer: { kind: 'virtual' },
      })
      await undo(request, `groups/${groupId}`)
      expect((await chainOf(request)).map((e) => e.id)).toEqual(['plate'])
    } finally {
      await request.delete(`${base}/${configId}`)
    }
  })

  test('Back to here puts a console change and a Host FX change back, as one group', async ({
    request,
  }) => {
    await setLevel(request, 6, -20)
    const chain = await chainOf(request)
    const decay = chain[0]?.params.decay as number
    // A moment, then a change on each mixer.
    await new Promise((resolve) => setTimeout(resolve, 50))
    const at = Date.now()
    await new Promise((resolve) => setTimeout(resolve, 50))
    await setLevel(request, 6, -5)
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 4.4 },
    })
    await tool(request, 'host_fx_add', { slotId: SLOT_ID, effect: 'room' })

    const res = await request.post('/api/mixing/changes/moment', {
      data: { at },
    })
    expect(res.status(), await res.text()).toBe(200)
    const back = (await res.json()).data as {
      groupId: string
      applied: number
      failed: unknown
    }
    expect(back.failed).toBeNull()
    expect(await levelOf(request, 6)).toBeCloseTo(-20, 0)
    expect(await chainOf(request)).toEqual(chain)
    expect((await chainOf(request))[0]?.params.decay).toBe(decay)

    // One group: its Undo puts both mixers where they were before going back.
    const res2 = await request.get(
      `/api/mixing/changes?limit=50&group=${back.groupId}`,
    )
    const grouped = (await res2.json()).data.changes as Change[]
    expect(new Set(grouped.map((c) => c.mixer?.kind))).toEqual(
      new Set(['console', 'virtual']),
    )
    await undo(request, `groups/${back.groupId}`)
    expect(await levelOf(request, 6)).toBeCloseTo(-5, 0)
    const again = await chainOf(request)
    expect(again.map((e) => e.id)).toEqual([...chain.map((e) => e.id), 'room'])
    expect(again[0]?.params.decay).toBe(4.4)
  })
})
