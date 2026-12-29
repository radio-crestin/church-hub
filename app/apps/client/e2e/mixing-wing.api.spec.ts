import {
  startWingEmulator,
  type WingEmulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  clearMixerAutomations,
  saveMixerAutomation,
  type TestValue,
} from './helpers/automations'
import { ExtraServer } from './helpers/extra-server'
import { forgetSimulatedMixers } from './helpers/forget-simulated-mixers'
import { runTool, tryTool } from './helpers/mixing-tool'

/**
 * A Behringer WING through the app (T-438), on a WING simulated from
 * Behringer's protocol document: found and connected like the other mixers,
 * its strips read, the same changes, tools, undo, backups and automations,
 * and moves on the desk followed. No real WING has been tried.
 */

test.describe.configure({ mode: 'serial' })

type Request = APIRequestContext

interface Strip {
  id: string
  kind: string
  number: number
  name: string
  color: string
  on: boolean
  level: number
  dcas: number[]
  muteGroups: number[]
}

interface Change {
  id: number
  groupId: string
  source: string
  reason: string | null
  change: { target: { kind: string; number?: number }; param: string }
  before: unknown
  after: unknown
  undoneBy: number | null
  resetOf: number | null
  setting?: { model: string; name: string; unit: string }
}

let wing: WingEmulator
let songId: number

const data = async (request: Request, path: string) => {
  const res = await request.get(path)
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data
}
const channel = async (request: Request, number: number): Promise<Strip> =>
  (await data(request, '/api/mixing/state')).channels[number - 1]
const apply = (request: Request, changes: unknown[]) =>
  request.post('/api/mixing/apply', { data: { changes } })
const changes = async (request: Request): Promise<Change[]> =>
  (await data(request, '/api/mixing/changes?limit=60')).changes
const undoGroup = (request: Request, groupId: string) =>
  request.post(`/api/mixing/changes/groups/${groupId}/undo`, { data: {} })
const params = (request: Request, target: string) =>
  data(request, `/api/mixing/params?target=${target}`) as Promise<
    {
      param: string
      description: string
      value: unknown
      unit: string | null
      type: { kind: string; min?: number; max?: number; values?: string[] }
    }[]
  >
const ch = (number: number) => ({ kind: 'channel', number })
/** Someone moves a strip's control right after the app has read that strip, while it still reads the others. */
function moveOnceRead(on: WingEmulator, path: string, value: number) {
  const strip = path.slice(0, path.lastIndexOf('/'))
  on.onRead = (node) => {
    if (node !== strip) return
    on.onRead = null
    on.move(path, value)
  }
}

test.describe('Mixing: a Behringer WING', () => {
  test.beforeAll(async ({ request }) => {
    wing = await startWingEmulator({ name: 'Main hall', model: 'wing-compact' })
    wing.move('ch/1/name', 'Pastor')
    wing.move('ch/1/col', 9)
    wing.move('ch/1/fdr', -3)
    wing.move('ch/1/tags', '#D12,#M7')
    wing.move('ch/40/name', 'Playback')
    wing.move('main/2/name', 'Stream')
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-wing', seconds: 600 },
    })
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E WING song ${Date.now()}`,
        slides: [{ content: 'Only slide', sortOrder: 0 }],
      },
    })
    songId = (await song.json()).data.id
    await clearMixerAutomations(request)
  })

  test.afterAll(async ({ request }) => {
    await clearMixerAutomations(request)
    await request.delete(`/api/songs/${songId}`)
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-wing', seconds: 0 },
    })
    await request.post('/api/mixing/disconnect')
    await forgetSimulatedMixers(request)
    await wing.close()
  })

  test('is found at its address and connected, with what it has', async ({
    request,
  }) => {
    const found = await request.post('/api/mixing/discover', {
      data: { host: '127.0.0.1', port: wing.port },
    })
    expect((await found.json()).data).toEqual([
      {
        kind: 'wing',
        host: '127.0.0.1',
        port: wing.port,
        name: 'Main hall',
        model: 'WING Compact',
        firmware: '3.1.0',
      },
    ])
    // An agent that doesn't know which mixer it is asks the address.
    const active = await runTool<{ status: { state: string } }>(
      request,
      'osc_connect_device',
      { deviceType: 'auto', ip: '127.0.0.1', port: wing.port },
    )
    expect(active.status.state).toMatch(/connect/)
    await expect
      .poll(async () => (await data(request, '/api/mixing/status')).state)
      .toBe('connected')
    const status = await data(request, '/api/mixing/status')
    expect(status.console).toMatchObject({
      kind: 'wing',
      model: 'WING Compact',
      name: 'Main hall',
    })
    expect(status.traits).toMatchObject({
      family: 'wing',
      effects: 16,
      muteGroups: 8,
      extraMains: 3,
      hostFx: false,
    })

    const state = await data(request, '/api/mixing/state')
    expect(
      [
        state.channels,
        state.returns,
        state.buses,
        state.fxSends,
        state.matrices,
        state.extraMains,
        state.dcas,
      ].map((strips) => strips.length),
    ).toEqual([40, 8, 16, 0, 8, 3, 16])
    expect(state.channels[0]).toMatchObject({
      id: 'ch/01',
      name: 'Pastor',
      color: 'Red',
      on: true,
      level: -3,
      dcas: [12],
      muteGroups: [7],
    })
    expect(state.channels[39].name).toBe('Playback')
    expect(state.main).toMatchObject({ id: 'main/1', kind: 'main' })
    expect(state.extraMains[0]).toMatchObject({
      id: 'main/2',
      kind: 'extramain',
      number: 2,
      name: 'Stream',
    })
  })

  test('takes the changes of every mixer, logged and undone as one', async ({
    request,
  }) => {
    const res = await apply(request, [
      { target: ch(1), param: 'level', value: -10 },
      { target: ch(1), param: 'on', value: false },
      { target: ch(1), param: 'eq/2/g', value: -4 },
      { target: ch(1), param: 'preamp/hpon', value: true },
      { target: ch(1), param: 'grp/dca', value: 0b11 },
      {
        target: { kind: 'send', channel: 1, bus: 5 },
        param: 'level',
        value: -6,
      },
      { target: { kind: 'extramain', number: 2 }, param: 'level', value: -12 },
      { target: { kind: 'dca', number: 16 }, param: 'level', value: -2 },
      { target: { kind: 'main' }, param: 'eq/8/type', value: 'HCut' },
    ])
    expect(res.status(), await res.text()).toBe(200)
    expect(wing.value('ch/1/fdr')).toBeCloseTo(-10, 1)
    expect(wing.value('ch/1/mute')).toBe(1)
    expect(wing.value('ch/1/eq/1g')).toBeCloseTo(-4, 1)
    expect(wing.value('ch/1/flt/lc')).toBe(1)
    expect(wing.value('ch/1/tags')).toBe('#M7,#D1,#D2')
    expect(wing.value('ch/1/send/5/lvl')).toBeCloseTo(-6, 1)
    expect(wing.value('main/2/fdr')).toBeCloseTo(-12, 1)
    expect(wing.value('dca/16/fdr')).toBeCloseTo(-2, 1)
    expect(wing.value('main/1/eq/heq')).toBe('CUT')
    expect(await channel(request, 1)).toMatchObject({
      level: -10,
      on: false,
      dcas: [1, 2],
      muteGroups: [7],
    })

    const [last] = await changes(request)
    expect((await undoGroup(request, last?.groupId as string)).status()).toBe(
      200,
    )
    expect(wing.value('ch/1/fdr')).toBeCloseTo(-3, 1)
    expect(wing.value('ch/1/mute')).toBe(0)
    expect(wing.value('ch/1/tags')).toBe('#M7,#D12')
    expect(wing.value('main/1/eq/heq')).toBe('SHV')
  })

  test('what it has not is refused, and nothing of the request is written', async ({
    request,
  }) => {
    const before = wing.writes.length
    for (const change of [
      { target: { kind: 'fxsend', number: 1 }, param: 'level', value: -5 },
      { target: ch(41), param: 'level', value: -5 },
      { target: { kind: 'extramain', number: 5 }, param: 'level', value: -5 },
      { target: ch(1), param: 'level', value: 12 },
      {
        target: { kind: 'console' },
        param: '/config/routing/CARD/1-8',
        value: 'AN1-8',
      },
    ]) {
      const res = await apply(request, [
        { target: ch(2), param: 'level', value: -30 },
        change,
      ])
      expect(res.status(), JSON.stringify(change)).toBe(400)
    }
    expect(wing.writes).toHaveLength(before)
  })

  test("a move on the desk shows and is logged as the console's", async ({
    request,
  }) => {
    wing.move('ch/3/fdr', -20)
    wing.move('ch/3/name', 'Choir')
    wing.move('bus/4/mute', 1)
    await expect
      .poll(async () => (await channel(request, 3)).level, { timeout: 15_000 })
      .toBe(-20)
    expect((await channel(request, 3)).name).toBe('Choir')
    await expect
      .poll(async () =>
        (await changes(request))
          .filter((change) => change.source === 'console')
          .map(({ change }) => `${change.target.kind}:${change.target.number}`),
      )
      .toEqual(expect.arrayContaining(['channel:3', 'bus:4']))
  })

  test("the agents' mixing tools work on it by the same names", async ({
    request,
  }) => {
    await runTool(request, 'mixing_channels', {
      channels: [{ target: 'channel:5', name: 'Lead', level: -8, on: true }],
    })
    await runTool(request, 'mixing_eq', {
      target: 'channel:5',
      on: true,
      bands: [{ band: 6, type: 'HShv', f: 9000, g: 3 }],
    })
    await runTool(request, 'mixing_compressor', {
      target: 'channel:5',
      on: true,
      ratio: '4.0',
      thr: -24,
    })
    await runTool(request, 'mixing_gate', {
      target: 'channel:5',
      on: true,
      thr: -50,
    })
    await runTool(request, 'mixing_fx', {
      number: 9,
      type: 'DE-S2',
    })
    await runTool(request, 'osc_set_parameter', {
      address: '/ch/05/mix/12/level',
      value: -9,
    })
    expect(wing.value('ch/5/name')).toBe('Lead')
    expect(wing.value('ch/5/eq/on')).toBe(1)
    expect(wing.value('ch/5/eq/heq')).toBe('SHV')
    expect(wing.value('ch/5/eq/hg')).toBeCloseTo(3, 1)
    expect(wing.value('ch/5/dyn/ratio')).toBe('4.0')
    expect(wing.value('ch/5/dyn/thr')).toBeCloseTo(-24, 1)
    expect(wing.value('ch/5/gate/thr')).toBeCloseTo(-50, 1)
    expect(wing.value('fx/9/mdl')).toBe('DE-S2')
    expect(wing.value('ch/5/send/12/lvl')).toBeCloseTo(-9, 1)
    const read = await runTool<{ value: unknown }[]>(
      request,
      'osc_get_parameter',
      { address: '/ch/05/dyn/thr' },
    )
    expect(read[0]?.value).toBe(-24)
  })

  test('a compressor swapped for another model shows its own controls, and undo brings the old one back as it was', async ({
    request,
  }) => {
    await apply(request, [
      { target: ch(6), param: 'dyn/thr', value: -31 },
      { target: ch(6), param: 'dyn/ratio', value: '6.0' },
    ])
    const own = await params(request, 'channel:6')
    const names = (list: typeof own) =>
      list.map(({ param }) => param).filter((param) => /^dyn\//.test(param))
    expect(names(own)).toContain('dyn/thr')
    expect(names(own).some((param) => param.startsWith('dyn/par/'))).toBe(false)

    const swap = await apply(request, [
      { target: ch(6), param: 'dyn/mode', value: '76LA' },
    ])
    expect(swap.status(), await swap.text()).toBe(200)
    const loaded = await params(request, 'channel:6')
    expect(names(loaded)).not.toContain('dyn/thr')
    const input = loaded.find(({ description }) => description === 'Input')
    expect(input).toMatchObject({ unit: 'dB', type: { min: -48, max: 0 } })
    const ratio = loaded.find(({ description }) => description === 'Ratio')
    expect(ratio?.type.values).toEqual(['4', '8', '12', '20', 'ALL'])
    const set = await apply(request, [
      { target: ch(6), param: ratio?.param, value: 'ALL' },
      { target: ch(6), param: input?.param, value: -12.5 },
    ])
    expect(set.status(), await set.text()).toBe(200)
    expect(wing.value('ch/6/dyn/ratio')).toBe('ALL')
    expect(wing.value('ch/6/dyn/in')).toBeCloseTo(-12.5, 1)
    // The log names each knob as its model does, and keeps to it whatever is loaded later.
    const named = async () =>
      (await changes(request)).find(
        ({ source, change }) =>
          source === 'operator' && change.param === input?.param,
      )?.setting
    expect(await named()).toEqual({ model: '76LA', name: 'Input', unit: 'dB' })
    // The standard compressor's threshold isn't there to be set.
    const refused = await apply(request, [
      { target: ch(6), param: 'dyn/thr', value: -10 },
    ])
    expect((await refused.json()).data?.failed ?? true).toBeTruthy()

    const swapped = (await changes(request)).find(
      ({ change }) => change.param === 'dyn/mode',
    )
    const undone = await undoGroup(request, swapped?.groupId as string)
    expect(undone.status(), await undone.text()).toBe(200)
    expect(wing.value('ch/6/dyn/mdl')).toBe('COMP')
    expect(wing.value('ch/6/dyn/thr')).toBeCloseTo(-31, 1)
    expect(wing.value('ch/6/dyn/ratio')).toBe('6.0')
    expect(await named()).toEqual({ model: '76LA', name: 'Input', unit: 'dB' })
    // What was set on the other model went with it: undoing that now changes nothing.
    const { groupId } = (await changes(request)).find(
      ({ source, change }) =>
        source === 'operator' && change.param === input?.param,
    ) as Change
    const late = await undoGroup(request, groupId)
    expect(late.status(), await late.text()).toBeLessThan(500)
    expect(wing.value('ch/6/dyn/mdl')).toBe('COMP')
    expect(wing.value('ch/6/dyn/thr')).toBeCloseTo(-31, 1)
    expect(wing.value('ch/6/dyn/ratio')).toBe('6.0')
  })

  test('a backup is taken whole, compared and restored, effects and all', async ({
    request,
  }) => {
    await apply(request, [
      { target: { kind: 'fx', number: 1 }, param: 'type', value: 'HALL' },
    ])
    const decay = (await params(request, 'fx:1')).find(
      ({ description }) => description === 'Decay',
    )
    expect(decay?.unit).toBe('s')
    await apply(request, [
      { target: { kind: 'fx', number: 1 }, param: decay?.param, value: 3 },
      { target: ch(8), param: 'name', value: 'Bass' },
      { target: ch(8), param: 'dyn/mode', value: 'LA' },
    ])
    const [hall, held] = [wing.value('fx/1/dcy'), wing.value('ch/8/dyn/peak')]
    const taken = await request.post('/api/mixing/scenes', {
      data: { kind: 'snapshot', name: 'WING set' },
    })
    expect(taken.status(), await taken.text()).toBe(201)
    const scene = (await taken.json()).data
    expect(scene).toMatchObject({ family: 'wing', missing: 0 })
    expect(scene.nodeCount).toBeGreaterThan(4000)

    await apply(request, [
      { target: { kind: 'fx', number: 1 }, param: 'type', value: 'ST-DL' },
      { target: ch(8), param: 'name', value: 'Other' },
      { target: ch(8), param: 'dyn/mode', value: 'COMP' },
      { target: ch(8), param: 'level', value: -40 },
    ])
    // The compare names a model's settings as the backup's model does.
    const compared = await request.post(
      `/api/mixing/scenes/${scene.id}/restore`,
      { data: { dryRun: true } },
    )
    const settings = (
      (await compared.json()).data.planned as Pick<
        Change['change'] & Change,
        'param' | 'setting'
      >[]
    ).filter(({ param }) => param.startsWith('dyn/par/'))
    expect(settings.map(({ setting }) => setting?.name)).toContain('Peak')
    const restored = await request.post(
      `/api/mixing/scenes/${scene.id}/restore`,
      { data: {} },
    )
    expect(restored.status(), await restored.text()).toBe(200)
    expect((await restored.json()).data).toMatchObject({ partial: false })
    expect(wing.value('fx/1/mdl')).toBe('HALL')
    expect(wing.value('fx/1/dcy')).toEqual(hall)
    expect(wing.value('ch/8/name')).toBe('Bass')
    expect(wing.value('ch/8/dyn/mdl')).toBe('LA')
    expect(wing.value('ch/8/dyn/peak')).toEqual(held)
    expect(wing.value('ch/8/fdr')).toBe(-144)
    // Now nothing differs.
    const again = await request.post(`/api/mixing/scenes/${scene.id}/restore`, {
      data: { dryRun: true },
    })
    expect((await again.json()).data.planned).toEqual([])
    await request.delete(`/api/mixing/scenes/${scene.id}`)
  })

  test("a strip's settings paste onto another, its compressor's model and controls with them", async ({
    request,
  }) => {
    await apply(request, [
      { target: ch(20), param: 'dyn/mode', value: '76LA' },
      { target: ch(20), param: 'eq/3/g', value: 4.5 },
      { target: ch(20), param: 'tool/on', value: true },
    ])
    const input = (await params(request, 'channel:20')).find(
      ({ description }) => description === 'Input',
    )
    await apply(request, [{ target: ch(20), param: input?.param, value: -20 }])
    const before = [
      wing.value('ch/21/dyn/mdl'),
      wing.value('ch/21/dyn/thr'),
      wing.value('ch/21/eq/2g'),
    ]
    const pasted = await runTool<{ groupId: string }>(
      request,
      'mixing_copy_strip',
      {
        from: 'channel:20',
        to: 'channel:21',
        sections: ['input', 'eq', 'comp'],
      },
    )
    expect(wing.value('ch/21/dyn/mdl')).toBe('76LA')
    expect(wing.value('ch/21/dyn/in')).toBeCloseTo(-20, 1)
    expect(wing.value('ch/21/eq/2g')).toBeCloseTo(4.5, 1)
    expect(wing.value('ch/21/flt/tf')).toBe(1)
    const undone = await undoGroup(request, pasted.groupId)
    expect(undone.status(), await undone.text()).toBe(200)
    expect([
      wing.value('ch/21/dyn/mdl'),
      wing.value('ch/21/dyn/thr'),
      wing.value('ch/21/eq/2g'),
    ]).toEqual(before)
    const left = (await changes(request)).filter(
      (change) =>
        change.groupId === pasted.groupId &&
        change.resetOf === null &&
        !change.undoneBy,
    )
    expect(left).toEqual([])
  })

  test('the scenes of its open show are listed and loaded, and one undo puts the mix back', async ({
    request,
  }) => {
    wing.openShow({
      name: 'Sunday',
      scenes: [
        { name: 'Prayer', values: [['ch/12/fdr', -40]] },
        {
          name: 'Worship',
          values: [
            ['ch/12/fdr', -6],
            ['ch/13/mute', 1],
          ],
        },
      ],
    })
    wing.move('ch/12/fdr', -20)
    wing.move('ch/13/mute', 0)
    const own = await data(request, '/api/mixing/console-snapshots')
    expect(own.show).toBe('Sunday')
    expect(own.slots.map(({ name }: { name: string }) => name)).toEqual([
      'Prayer',
      'Worship',
    ])
    const res = await request.post('/api/mixing/console-snapshots/2/load')
    expect(res.status(), await res.text()).toBe(200)
    const loaded = (await res.json()).data
    expect(loaded).toMatchObject({ slot: 2, name: 'Worship', changed: 2 })
    expect(Number(wing.value('ch/12/fdr'))).toBeCloseTo(-6, 1)
    const undone = await undoGroup(request, loaded.groupId)
    expect(undone.status(), await undone.text()).toBe(200)
    expect(Number(wing.value('ch/12/fdr'))).toBeCloseTo(-20, 1)
    expect(wing.value('ch/13/mute')).toBe(0)
    // Its scenes are kept on the WING: nothing here saves over them, nor resets it.
    for (const path of ['console-snapshots/1/save', 'console-initialise']) {
      const refused = await request.post(`/api/mixing/${path}`, {
        data: { name: 'Mine', confirmed: true, confirmName: 'Main hall' },
      })
      expect(refused.status(), path).toBe(400)
    }
  })

  test('what would rewire it is refused until a real WING was tried, and writes nothing', async ({
    request,
  }) => {
    const from = wing.writes.length
    for (const [tool, input] of [
      [
        'host_fx_routing_plan',
        { name: 'Plate', kind: 'send', bus: 3, returnChannel: 40 },
      ],
      ['console_setup_plan', {}],
    ] as const) {
      const { status, body } = await tryTool(request, tool, input)
      expect(status, `${tool}: ${body}`).toBe(400)
      expect(body).toContain('WING yet')
    }
    expect(wing.writes).toHaveLength(from)
  })

  test("automations set it, skip what it hasn't, and never its patching or +48V", async ({
    request,
  }) => {
    await apply(request, [
      { target: ch(10), param: 'level', value: 0 },
      { target: ch(11), param: 'on', value: true },
    ])
    const phantom = wing.value('io/in/LCL/10/vph')
    const from = wing.writes.length
    await saveMixerAutomation(request, {
      trigger: { kind: 'song', songIds: [songId] },
      values: [
        { target: ch(10), param: 'level', value: -14 },
        { target: ch(11), param: 'on', value: false },
        { target: { kind: 'extramain', number: 3 }, param: 'level', value: -7 },
        // Of an X Air: a WING has no FX sends.
        { target: { kind: 'fxsend', number: 2 }, param: 'level', value: -3 },
      ],
    })
    const shown = await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    expect(shown.ok()).toBe(true)
    await expect.poll(() => Number(wing.value('ch/10/fdr'))).toBeCloseTo(-14, 1)
    await expect.poll(() => Number(wing.value('main/3/fdr'))).toBeCloseTo(-7, 1)
    expect(wing.value('ch/11/mute')).toBe(1)
    expect(wing.writes.slice(from).map(({ path }) => path)).toEqual([
      'ch/10/fdr',
      'ch/11/mute',
      'main/3/fdr',
    ])
    // The song is over: what it set goes back.
    await request.post('/api/presentation/stop')
    await expect.poll(() => Number(wing.value('ch/10/fdr'))).toBeCloseTo(0, 1)
    await expect.poll(() => wing.value('ch/11/mute')).toBe(0)

    for (const setup of [
      {
        target: { kind: 'headamp', number: 10 },
        param: 'phantom',
        value: true,
      },
      { target: ch(10), param: 'config/srcgrp', value: 'USB' },
      {
        target: { kind: 'console' },
        param: '/routing/local/01/grp',
        value: 'USB',
      },
    ]) {
      const res = await request.post('/api/automations/mixer', {
        data: {
          mixer: null,
          atEnd: 'restore',
          enabled: true,
          trigger: { kind: 'always' },
          values: [setup],
        },
      })
      expect(res.status(), await res.text()).toBe(400)
    }
    expect(wing.value('io/in/LCL/10/vph')).toBe(phantom)
    expect(wing.value('ch/10/in/conn/grp')).toBe('LCL')
    expect(wing.value('io/out/LCL/1/grp')).toBe('OFF')
  })

  test('a song may load another compressor: the old one comes back as it was set', async ({
    request,
  }) => {
    const compressor = { target: ch(12), param: 'dyn/mode' }
    await apply(request, [{ ...compressor, value: 'LA' }])
    const gain = (await params(request, 'channel:12')).find(
      ({ param, description }) =>
        param.startsWith('dyn/par/') && description === 'Gain',
    )
    await apply(request, [
      { ...compressor, value: 'COMP' },
      { target: ch(12), param: 'dyn/thr', value: -27 },
      { target: ch(12), param: 'dyn/ratio', value: '6.0' },
    ])
    await saveMixerAutomation(request, {
      trigger: { kind: 'song', songIds: [songId] },
      // The knob before its model: the model is loaded first all the same.
      values: [
        { target: ch(12), param: gain?.param as string, value: 40 },
        { ...compressor, value: 'LA' },
      ],
    })
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await expect.poll(() => wing.value('ch/12/dyn/mdl')).toBe('LA')
    await expect.poll(() => Number(wing.value('ch/12/dyn/ingain'))).toBe(40)

    await request.post('/api/presentation/stop')
    await expect.poll(() => wing.value('ch/12/dyn/mdl')).toBe('COMP')
    await expect
      .poll(() => Number(wing.value('ch/12/dyn/thr')))
      .toBeCloseTo(-27, 1)
    await expect.poll(() => wing.value('ch/12/dyn/ratio')).toBe('6.0')
  })

  /**
   * Saves an automation for a song, beside a fader's move, lets the desk move,
   * shows the song; returns what was written. `fader`: a channel of its own
   * each time, since automations may move one control only so often.
   */
  const setsForSong = async (
    request: Request,
    fader: number,
    values: TestValue[],
    onDesk = () => {},
  ): Promise<string[]> => {
    await clearMixerAutomations(request)
    wing.move(`ch/${fader}/fdr`, 0)
    await saveMixerAutomation(request, {
      trigger: { kind: 'song', songIds: [songId] },
      values: [...values, { target: ch(fader), param: 'level', value: -13 }],
    })
    onDesk()
    const from = wing.writes.length
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    try {
      await expect
        .poll(() => Number(wing.value(`ch/${fader}/fdr`)))
        .toBeCloseTo(-13, 1)
      return wing.writes.slice(from).map(({ path }) => path)
    } finally {
      await request.post('/api/presentation/stop')
      await clearMixerAutomations(request)
    }
  }

  test('an automation skips each value the WING has not, and sets the rest', async ({
    request,
  }) => {
    // An X32 and an X Air have these; a WING has the control, not the value.
    const values = [
      { param: 'dyn/ratio', value: '7.0' },
      { param: 'eq/1/type', value: 'LCut' },
      { param: 'eq/1/f', value: 2500 },
      { param: 'eq/2/q', value: 0.3 },
      { param: 'gate/hold', value: 500 },
      { param: 'gate/mode', value: 'EXP2' },
    ].map((value) => ({ target: ch(15), ...value }))
    expect(await setsForSong(request, 14, values)).toEqual(['ch/14/fdr'])
  })

  test("an automation's setting of one model is never written on another's", async ({
    request,
  }) => {
    await apply(request, [{ target: ch(15), param: 'dyn/mode', value: '76LA' }])
    const input = (await params(request, 'channel:15')).find(
      ({ description }) => description === 'Input',
    )
    const values = [
      { target: ch(15), param: input?.param as string, value: -24 },
    ]
    expect(await setsForSong(request, 16, values)).toEqual([
      'ch/15/dyn/in',
      'ch/16/fdr',
    ])
    for (const [i, model] of ['SBUS', 'LA', 'COMP'].entries()) {
      const fader = 17 + i
      wing.move('ch/15/dyn/mdl', '76LA')
      const written = await setsForSong(request, fader, values, () =>
        wing.move('ch/15/dyn/mdl', model),
      )
      expect(written, `${model} is loaded`).toEqual([`ch/${fader}/fdr`])
    }
  })

  test("two at once on a strip's DCAs and mute groups both hold", async ({
    request,
  }) => {
    wing.move('ch/16/tags', 'choir')
    const both = await Promise.all([
      apply(request, [{ target: ch(16), param: 'grp/dca', value: 0b110 }]),
      apply(request, [{ target: ch(16), param: 'grp/mute', value: 0b1 }]),
    ])
    for (const res of both) expect(res.status(), await res.text()).toBe(200)
    await expect
      .poll(async () => {
        const { dcas, muteGroups } = await channel(request, 16)
        return { dcas, muteGroups }
      })
      .toEqual({ dcas: [2, 3], muteGroups: [1] })
    // On the desk too, beside the strip's own tag.
    expect(String(wing.value('ch/16/tags')).split(',').sort()).toEqual([
      '#D2',
      '#D3',
      '#M1',
      'choir',
    ])
  })

  test("an agent's proposal for one compressor isn't applied once another is loaded", async ({
    request,
  }) => {
    const load = (value: string) =>
      apply(request, [{ target: ch(20), param: 'dyn/mode', value }])
    await load('LA')
    const gain = (await params(request, 'channel:20')).find(
      ({ param, description }) =>
        param.startsWith('dyn/par/') && description === 'Gain',
    )
    const { id } = await runTool<{ id: string }>(request, 'proposal_save', {
      reason: 'E2E: more gain',
      changes: [{ target: 'channel:20', param: gain?.param, value: 40 }],
    })
    const decide = () =>
      tryTool(request, 'app_proposal_decide', { id, decision: 'apply' })
    await load('76LA')
    const from = wing.writes.length
    const refused = await decide()
    expect(refused.status, refused.body).toBe(400)
    expect(wing.writes.slice(from)).toEqual([])

    await load('LA')
    const applied = await decide()
    expect(applied.status, applied.body).toBe(200)
    expect(Number(wing.value('ch/20/dyn/ingain'))).toBe(40)
  })

  const isNow = (request: Request, state: string) =>
    expect
      .poll(async () => (await data(request, '/api/mixing/status')).state, {
        timeout: 30_000,
        intervals: [20],
      })
      .toBe(state)

  /** What changed while it was away, while it was read again and from the moment it is connected. */
  const followsAgain = async (request: Request, back: () => Promise<void>) => {
    await isNow(request, 'reconnecting')
    await back()
    wing.move('ch/1/fdr', -33)
    moveOnceRead(wing, 'ch/3/fdr', -21)
    await isNow(request, 'connected')
    wing.move('ch/2/fdr', -17)
    await expect
      .poll(async () =>
        Promise.all(
          [1, 2, 3].map(async (n) =>
            Math.round((await channel(request, n)).level),
          ),
        ),
      )
      .toEqual([-33, -17, -21])
  }

  test('is lost and found again, and no move is missed from then on', async ({
    request,
  }) => {
    const { port } = wing
    await wing.close()
    await followsAgain(request, async () => {
      wing = await startWingEmulator({ port, name: 'Main hall' })
      wing.leave()
      wing.comeBack()
    })
  })

  test('its network drops and comes back, and no move is missed from then on', async ({
    request,
  }) => {
    for (const n of [1, 2, 3]) wing.move(`ch/${n}/fdr`, 0)
    wing.leave()
    await followsAgain(request, async () => {
      wing.move('ch/23/dyn/mdl', 'LA')
      wing.comeBack()
    })
    // The compressor loaded while it was away is followed as well.
    const gain = async () =>
      (await params(request, 'channel:23')).find(
        ({ param, description }) =>
          param.startsWith('dyn/par/') && description === 'Gain',
      )?.value
    expect(await gain()).not.toBe(40)
    wing.move('ch/23/dyn/ingain', 40)
    await expect.poll(gain).toBe(40)
  })

  test('a strip changed while it is opened shows the change, whoever made it', async ({
    request,
  }) => {
    // Another compressor and back: its settings are not known any more, so opening the strip reads them.
    wing.move('ch/22/dyn/mdl', 'LA')
    wing.move('ch/22/dyn/mdl', 'COMP')
    wing.move('ch/22/fdr', -12)
    await expect
      .poll(async () => Math.round((await channel(request, 22)).level))
      .toBe(-12)
    let applied = 0
    wing.onRead = async (node) => {
      if (node !== 'ch/22') return
      wing.onRead = null
      wing.move('ch/22/dyn/thr', -31)
      const own = { target: ch(22), param: 'dyn/knee', value: 4 }
      applied = (await apply(request, [own])).status()
    }
    const opened = async () => {
      const all = await params(request, 'channel:22')
      return ['dyn/thr', 'dyn/knee'].map(
        (name) => all.find(({ param }) => param === name)?.value,
      )
    }
    expect(await opened()).toEqual([-31, 4])
    expect(applied, 'it was read, and changed meanwhile').toBe(200)
    expect(await opened()).toEqual([-31, 4])
  })

  test('is saved like any other mixer', async ({ request }) => {
    const { consoles } = await data(request, '/api/mixing/consoles')
    expect(consoles ?? (await data(request, '/api/mixing/consoles'))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'wing', port: wing.port }),
      ]),
    )
    const tools = await tryTool(request, 'osc_get_scene', { strip: 'ch/01' })
    expect(tools.status, tools.body).toBe(200)
  })
})

/** A computer whose Church Hub has never met a WING: what it knows of one, it learns while connected. */
test.describe('Mixing: a WING Church Hub meets for the first time', () => {
  const server = new ExtraServer()
  test.afterAll(() => server.dispose())

  // One that refuses its own connection gives no scale by itself; the other gives them all.
  for (const locked of [true, false]) {
    test(`a strip pasted onto one just like it changes nothing, ${locked ? 'before' : 'once'} the scales are known`, async () => {
      const own = await startWingEmulator({ name: 'All alike', locked })
      try {
        await server.start()
        const api = await server.adminRequest()
        await runTool(api, 'osc_connect_device', {
          deviceType: 'wing',
          ip: '127.0.0.1',
          port: own.port,
        })
        if (!locked)
          await expect
            .poll(() => server.log.includes('WING parameters read'), {
              timeout: 30_000,
            })
            .toBe(true)
        const { applied } = await runTool<{ applied: Change[] }>(
          api,
          'mixing_copy_strip',
          {
            from: 'channel:1',
            to: 'channel:2',
            sections: ['input', 'gate', 'eq', 'comp', 'sends'],
          },
        )
        expect(
          applied.map(({ change, before, after }) => [
            change.param,
            before,
            after,
          ]),
        ).toEqual([])
        await api.post('/api/mixing/disconnect')
      } finally {
        await server.stop()
        await own.close()
      }
    })
  }

  test('Changes lists what was moved while away, and nothing nobody did', async () => {
    const own = await startWingEmulator({ name: 'Untouched' })
    const away = async (api: Request) =>
      (await data(api, '/api/mixing/changes?limit=200')).changes
        .filter(({ source }: Change) => source === 'console')
        .map(({ change, after }: Change) => [change.param, after])
    const learned = () =>
      expect
        .poll(() => server.log.includes('WING parameters read'), {
          timeout: 30_000,
        })
        .toBe(true)
    const address = { kind: 'wing', host: '127.0.0.1', port: own.port }
    try {
      await server.start()
      let api = await server.adminRequest()
      await runTool(api, 'osc_connect_device', {
        deviceType: 'wing',
        ip: address.host,
        port: address.port,
      })
      await learned()
      expect(await away(api)).toEqual([])

      await api.post('/api/mixing/disconnect')
      own.move('ch/1/fdr', -20)
      await runTool(api, 'osc_connect_device', {
        deviceType: 'wing',
        ip: address.host,
        port: address.port,
      })
      await expect.poll(() => away(api)).toContainEqual(['level', -20])
      expect(await away(api)).toEqual([['level', -20]])

      // The computer is off for the night.
      await server.stop()
      own.move('ch/1/fdr', -30)
      await server.start()
      api = await server.adminRequest()
      await learned()
      await expect.poll(() => away(api)).toContainEqual(['level', -30])
      expect(await away(api)).toEqual([
        ['level', -30],
        ['level', -20],
      ])
    } finally {
      await server.stop()
      await own.close()
    }
  })
})
