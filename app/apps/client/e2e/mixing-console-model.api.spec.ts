import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The full console model on the practice mixer (an X32): every strip kind,
 * every parameter of a strip (gate, EQ, compressor, insert, sends, preamp)
 * read and written through the one tracked path, values checked against the
 * console's own ranges, a drag logged as one change, and the saved consoles
 * of Settings › Mixing › Devices.
 */

interface ParamInfo {
  target: Record<string, unknown>
  param: string
  address: string
  unit: string | null
  type: { kind: string }
  value: boolean | number | string | null
}

interface Change {
  id: number
  change: { target: Record<string, unknown>; param: string; value: unknown }
  before: unknown
  after: unknown
  undoneBy: number | null
}

const CH1 = { kind: 'channel', number: 1 }

async function params(
  request: APIRequestContext,
  target: string,
): Promise<ParamInfo[]> {
  const res = await request.get(
    `/api/mixing/params?target=${encodeURIComponent(target)}`,
  )
  expect(res.status()).toBe(200)
  return (await res.json()).data as ParamInfo[]
}

async function valueOf(
  request: APIRequestContext,
  target: string,
  param: string,
) {
  const found = (await params(request, target)).find((p) => p.param === param)
  return found?.value
}

async function apply(request: APIRequestContext, data: object) {
  return request.post('/api/mixing/apply', { data })
}

async function changesOf(request: APIRequestContext, param: string) {
  const res = await request.get('/api/mixing/changes?limit=50')
  const { changes } = (await res.json()).data as { changes: Change[] }
  return changes.filter((c) => c.change.param === param)
}

test.describe('Mixing: the full console model', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test('the state has every strip kind, with pan and DCA groups', async ({
    request,
  }) => {
    const state = (await (await request.get('/api/mixing/state')).json()).data
    expect(state.channels).toHaveLength(32)
    expect(state.returns).toHaveLength(16)
    expect(state.buses).toHaveLength(16)
    expect(state.matrices).toHaveLength(6)
    expect(state.dcas).toHaveLength(8)
    expect(state.fxSends).toHaveLength(0)
    expect(state.channels[0]).toMatchObject({ id: 'ch/01', kind: 'channel' })
    expect(typeof state.channels[0].pan).toBe('number')
    expect(Array.isArray(state.channels[0].dcas)).toBe(true)
    expect(state.dcas[0]).toMatchObject({ id: 'dca/1', pan: null, dcas: [] })
  })

  test("a channel's parameters: gate, EQ, compressor, insert, sends and preamp", async ({
    request,
  }) => {
    const all = await params(request, 'channel:1')
    const names = all.map((p) => p.param)
    for (const name of [
      'on',
      'level',
      'name',
      'mix/pan',
      'preamp/hpf',
      'gate/thr',
      'dyn/ratio',
      'eq/1/f',
      'eq/4/g',
      'insert/on',
      'grp/dca',
    ]) {
      expect(names).toContain(name)
    }
    const send = all.find(
      (p) =>
        p.target.kind === 'send' && p.target.bus === 5 && p.param === 'level',
    )
    expect(send?.address).toBe('/ch/01/mix/05/level')
    const gain = all.find(
      (p) => p.target.kind === 'headamp' && p.param === 'gain',
    )
    expect(gain?.address).toBe('/headamp/000/gain')
    expect(all.find((p) => p.param === 'eq/1/f')?.unit).toBe('Hz')
  })

  test('writes any parameter, read back, and refuses what the console cannot take', async ({
    request,
  }) => {
    const res = await apply(request, {
      changes: [
        { target: CH1, param: 'eq/2/g', value: 4.5 },
        { target: CH1, param: 'gate/on', value: true },
        { target: CH1, param: 'dyn/ratio', value: '4.0' },
        { target: { kind: 'fx', number: 1 }, param: 'par/01', value: 40 },
      ],
    })
    expect(res.status()).toBe(200)
    expect(await valueOf(request, 'channel:1', 'eq/2/g')).toBe(4.5)
    expect(await valueOf(request, 'channel:1', 'gate/on')).toBe(true)
    expect(await valueOf(request, 'channel:1', 'dyn/ratio')).toBe('4.0')
    expect(await valueOf(request, 'fx:1', 'par/01')).toBe(40)

    const outOfRange = await apply(request, {
      changes: [{ target: CH1, param: 'eq/2/g', value: 40 }],
    })
    expect(outOfRange.status()).toBe(400)
    const unknown = await apply(request, {
      changes: [{ target: CH1, param: 'eq/9/g', value: 1 }],
    })
    expect(unknown.status()).toBe(400)
    const noStrip = await apply(request, {
      changes: [
        { target: { kind: 'fxsend', number: 1 }, param: 'on', value: true },
      ],
    })
    expect(noStrip.status()).toBe(400)
    expect(await valueOf(request, 'channel:1', 'eq/2/g')).toBe(4.5)
  })

  test('a drag is one change from its first value to its last, undone in one step', async ({
    request,
  }) => {
    // Two writes, so the one to 0 changes the value and is logged.
    for (const value of [5, 0]) {
      await apply(request, {
        changes: [{ target: CH1, param: 'mix/pan', value }],
      })
    }
    const gesture = `drag-${Date.now()}`
    for (const [value, end] of [
      [10, false],
      [20, false],
      [30, false],
      [40, true],
    ] as const) {
      const res = await apply(request, {
        changes: [{ target: CH1, param: 'mix/pan', value }],
        gesture: { id: gesture, end },
      })
      expect(res.status()).toBe(200)
    }
    expect(await valueOf(request, 'channel:1', 'mix/pan')).toBe(40)
    const [drag] = await changesOf(request, 'mix/pan')
    expect(drag).toMatchObject({ before: 0, after: 40 })
    const second = (await changesOf(request, 'mix/pan'))[1]
    expect(second?.after).toBe(0)

    const undo = await request.post(`/api/mixing/changes/${drag?.id}/undo`)
    expect(undo.status()).toBe(200)
    expect(await valueOf(request, 'channel:1', 'mix/pan')).toBe(0)
  })

  test('a console address names the same parameter as its target', async ({
    request,
  }) => {
    const res = await apply(request, {
      changes: [
        { target: { kind: 'console' }, param: '/ch/02/mix/on', value: 'OFF' },
      ],
    })
    expect(res.status()).toBe(200)
    const { applied } = (await res.json()).data as { applied: Change[] }
    expect(applied[0]?.change).toMatchObject({
      target: { kind: 'channel', number: 2 },
      param: 'on',
      value: false,
    })
    await apply(request, {
      changes: [
        { target: { kind: 'channel', number: 2 }, param: 'on', value: true },
      ],
    })
  })

  test('the parameter list by section', async ({ request }) => {
    const res = await request.get('/api/mixing/parameters?section=ch/01/eq')
    const list = (await res.json()).data as { address: string }[]
    expect(list.length).toBeGreaterThan(10)
    expect(list.every((p) => p.address.startsWith('/ch/01/eq'))).toBe(true)
  })

  test('Settings › Mixing › Devices: save, rename, connect and forget consoles', async ({
    request,
  }) => {
    const listed = async () =>
      (await (await request.get('/api/mixing/consoles')).json()).data as {
        consoles: { id: string; name: string; kind: string; active: boolean }[]
      }
    const practice = (await listed()).consoles.find(
      (c) => c.kind === 'practice',
    )
    expect(practice?.active).toBe(true)

    const added = await request.post('/api/mixing/consoles', {
      data: { kind: 'x32', host: '192.0.2.10', name: 'Main hall' },
    })
    expect(added.status()).toBe(201)
    const hall = (await added.json()).data as { id: string }
    const renamed = await request.put(`/api/mixing/consoles/${hall.id}`, {
      data: { kind: 'x32', host: '192.0.2.10', name: 'Main hall X32' },
    })
    expect((await renamed.json()).data.name).toBe('Main hall X32')
    expect(
      (await listed()).consoles.find((c) => c.id === hall.id),
    ).toMatchObject({ name: 'Main hall X32', active: false })

    const back = await request.post(
      `/api/mixing/consoles/${practice?.id}/connect`,
    )
    expect((await back.json()).data.state).toBe('connected')

    const forgotten = await request.delete(`/api/mixing/consoles/${hall.id}`)
    expect(forgotten.status()).toBe(200)
    expect((await listed()).consoles.some((c) => c.id === hall.id)).toBe(false)
  })

  test('Settings › Mixing › Devices: one console is the chosen one, and moving it reconnects there', async ({
    request,
  }) => {
    const listed = async () =>
      (await (await request.get('/api/mixing/consoles')).json()).data as {
        consoles: { id: string; active: boolean }[]
        status: { state: string; console: { host: string } | null }
      }
    const activeIds = async () =>
      (await listed()).consoles.filter((c) => c.active).map((c) => c.id)
    const [practice] = await activeIds()
    expect(practice).toBeDefined()

    // A second practice mixer shares the first one's address: only the connected one is active.
    const copy = (
      await (
        await request.post('/api/mixing/consoles', {
          data: { kind: 'practice', name: 'Youth practice' },
        })
      ).json()
    ).data as { id: string }
    expect(await activeIds()).toEqual([practice])
    await request.post(`/api/mixing/consoles/${copy.id}/connect`)
    expect(await activeIds()).toEqual([copy.id])

    // Forgetting the chosen one disconnects it.
    await request.delete(`/api/mixing/consoles/${copy.id}`)
    expect(await listed()).toMatchObject({
      status: { state: 'disconnected', console: null },
    })
    expect(await activeIds()).toEqual([])

    // The chosen console given a new address connects there, and stays the chosen one.
    const hall = (
      await (
        await request.post('/api/mixing/consoles', {
          data: { kind: 'x32', host: '192.0.2.20', name: 'Hall' },
        })
      ).json()
    ).data as { id: string }
    await request.post(`/api/mixing/consoles/${hall.id}/connect`)
    const moved = await request.put(`/api/mixing/consoles/${hall.id}`, {
      data: { kind: 'x32', host: '192.0.2.21', name: 'Hall' },
    })
    expect(moved.status()).toBe(200)
    const after = await listed()
    expect(after.status.console?.host).toBe('192.0.2.21')
    expect(await activeIds()).toEqual([hall.id])

    await request.delete(`/api/mixing/consoles/${hall.id}`)
  })
})
