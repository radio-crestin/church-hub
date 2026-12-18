import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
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

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * Room measurement on the console (CH-294, AI Mixing's measure-tools): an
 * analysed measurement's corrections applied as one change set and undone
 * exactly, and a measurement's routing (only the speaker under test plays)
 * written as one change set and put back exactly, an interrupted one put
 * back before the next. On the practice X32 and an XR18 emulator.
 */

type Value = boolean | number | string

const ROOM = 'measure-spec-hall'
const MEASUREMENT = '2026-12-18-sweep'

interface Plan {
  speakerId: string
  eqPrefix: string
  steps: { address: string; value: Value }[]
  manual: string[]
}

async function tool<T = unknown>(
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
  name: string,
  input: object,
  status = 400,
): Promise<string> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).error as string
}

async function connect(request: APIRequestContext, data: object) {
  const res = await request.post('/api/mixing/connect', { data })
  expect((await res.json()).data.state).toBe('connected')
}

async function read(
  request: APIRequestContext,
  addresses: string[],
): Promise<Value[]> {
  const values = await tool<{ value: Value }[]>(request, 'osc_get_parameter', {
    address: addresses,
  })
  return values.map((v) => v.value)
}

async function write(
  request: APIRequestContext,
  values: [string, Value][],
): Promise<void> {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: values.map(([param, value]) => ({
        target: { kind: 'console' },
        param,
        value,
      })),
    },
  })
  expect(res.status(), await res.text()).toBe(200)
}

async function route(request: APIRequestContext, data: object) {
  return request.post('/api/mixing/test/measure-routing', { data })
}

async function restore(request: APIRequestContext, groupId: string) {
  const res = await request.post('/api/mixing/test/measure-routing/restore', {
    data: { groupId },
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as { restored: number; refused: unknown[] }
}

/** The analysis's results.json, written where the measurement store keeps it. */
async function writeResults(request: APIRequestContext) {
  const info = await (await request.get('/api/database/info')).json()
  const dir = join(
    info.data.dataDir as string,
    'mixing',
    'rooms',
    ROOM,
    'measurements',
    MEASUREMENT,
  )
  mkdirSync(dir, { recursive: true })
  const results = {
    speakers: {
      monitor: {
        suggestions: {
          peq: [
            { type: 'PEQ', freqHz: 125, gainDb: -4.5, q: 4, reason: 'mode' },
            { type: 'HShv', freqHz: 8000, gainDb: 2, q: 0.7 },
          ],
          gainDb: -2,
          delayMs: 1.5,
          invertPolarity: true,
        },
        curve: [1, 2, 3],
      },
      'main-l': {
        suggestions: {
          peq: [{ type: 'PEQ', freqHz: 250, gainDb: -3, q: 2 }],
          gainDb: 1,
        },
      },
      'main-r': {
        suggestions: { peq: [{ type: 'PEQ', freqHz: 400, gainDb: -2, q: 2 }] },
      },
    },
    alignment: { reliable: true },
  }
  writeFileSync(join(dir, 'results.json'), JSON.stringify(results))
  return dir
}

/** What the corrections and the routing touch on bus 5, its X32 output and channel 20. */
const X32_BUS5 = [
  '/bus/05/eq/on',
  ...[1, 2, 3, 6].flatMap((b) =>
    ['type', 'f', 'g', 'q'].map((p) => `/bus/05/eq/${b}/${p}`),
  ),
  '/bus/05/mix/fader',
  '/bus/05/mix/on',
  '/bus/05/dyn/on',
  '/bus/05/insert/on',
  '/main/st/eq/on',
  '/main/st/eq/1/g',
  '/main/st/mix/on',
  '/main/st/mix/fader',
]
const CH20 = [
  '/ch/20/config/name',
  '/ch/20/preamp/invert',
  '/ch/20/preamp/hpon',
  '/ch/20/gate/on',
  '/ch/20/dyn/on',
  '/ch/20/eq/on',
  '/ch/20/insert/on',
  '/ch/20/mix/fader',
  '/ch/20/mix/on',
  '/ch/20/mix/st',
  '/ch/20/mix/mono',
  '/ch/20/mix/pan',
  ...Array.from(
    { length: 16 },
    (_, i) => `/ch/20/mix/${String(i + 1).padStart(2, '0')}/on`,
  ),
  '/ch/20/mix/05/level',
]
const CHANNELS_ON = Array.from(
  { length: 32 },
  (_, i) => `/ch/${String(i + 1).padStart(2, '0')}/mix/on`,
)
const PRACTICE = [...X32_BUS5, ...CH20, ...CHANNELS_ON]

test.describe('Mixing: room measurement on the console', () => {
  test.describe.configure({ mode: 'serial' })

  let emulator: Xr18Emulator | null = null
  let original: Value[] = []

  test.beforeAll(async ({ request }) => {
    expect(
      (await (await connectFreshPracticeMixer(request)).json()).data.state,
    ).toBe('connected')
    original = await read(request, PRACTICE)
    const room = await tool<{ id: string }>(request, 'room_create', {
      name: 'Measure spec hall',
    })
    expect(room.id).toBe(ROOM)
    for (const speaker of [
      {
        name: 'Monitor',
        role: 'monitor',
        output: {
          kind: 'bus',
          number: 5,
          physical: { port: 'local', number: 9 },
        },
      },
      { name: 'Main L', role: 'main-left', output: { kind: 'main-l' } },
      { name: 'Main R', role: 'main-right', output: { kind: 'main-r' } },
    ]) {
      await tool(request, 'room_set_speaker', { roomId: ROOM, ...speaker })
    }
    await tool(request, 'room_link_measurement', {
      roomId: ROOM,
      id: MEASUREMENT,
      title: 'Sweep of the hall',
      kind: 'sweep',
    })
  })

  test.afterAll(async ({ request }) => {
    await connect(request, { kind: 'practice' })
    // Whatever a failed test left: the practice mixer as this spec found it.
    await write(
      request,
      PRACTICE.map((address, i) => [address, original[i] as Value]),
    )
    await tool(request, 'room_delete', { roomId: ROOM, confirm: true })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await resetPracticeMixer(request)
    await emulator?.close()
  })

  test('corrections: a dry run writes nothing, a real one needs the user, the shared main EQ needs a choice, view rights are refused', async ({
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    const dir = await writeResults(request)
    const input = { roomId: ROOM, measurementId: MEASUREMENT }

    const dry = await tool<{ plans: Plan[]; manual: string[] }>(
      request,
      'measure_apply_corrections',
      { ...input, speakerIds: ['monitor'], dryRun: true },
    )
    const [plan] = dry.plans
    expect(plan).toMatchObject({ speakerId: 'monitor', eqPrefix: '/bus/05' })
    const step = (address: string) =>
      plan?.steps.find((s) => s.address === address)?.value
    expect(step('/bus/05/eq/1/g')).toBe(-4.5)
    expect(step('/bus/05/eq/2/type')).toBe('HShv')
    expect(step('/bus/05/eq/3/g')).toBe(0)
    expect(step('/outputs/main/09/delay/time')).toBe(1.5)
    expect(step('/outputs/main/09/invert')).toBe(true)
    expect(await read(request, X32_BUS5)).toEqual(
      original.slice(0, X32_BUS5.length),
    )

    // A person's dragged EQ points replace the suggestion, field by field.
    const own = await tool<{ plans: Plan[] }>(
      request,
      'measure_apply_corrections',
      {
        ...input,
        speakerIds: ['monitor'],
        dryRun: true,
        override: {
          monitor: { peq: [{ type: 'PEQ', freqHz: 100, gainDb: -6, q: 3 }] },
        },
      },
    )
    const owned = own.plans[0]?.steps
    expect(owned?.find((s) => s.address === '/bus/05/eq/1/g')?.value).toBe(-6)
    expect(owned?.find((s) => s.address === '/bus/05/eq/2/g')?.value).toBe(0)
    expect(
      owned?.find((s) => s.address === '/outputs/main/09/invert')?.value,
    ).toBe(true)

    expect(
      await refused(request, 'measure_apply_corrections', {
        ...input,
        speakerIds: ['monitor'],
      }),
    ).toContain('agreement')
    expect(
      await refused(request, 'measure_apply_corrections', {
        ...input,
        dryRun: true,
      }),
    ).toContain('mainEqFrom')
    const left = await tool<{ plans: Plan[]; manual: string[] }>(
      request,
      'measure_apply_corrections',
      { ...input, speakerIds: ['main-l'], dryRun: true },
    )
    expect(left.plans[0]?.eqPrefix).toBe('/main/st')
    expect(left.manual.join(' ')).toContain('share the main fader')

    const viewer = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      for (const name of [
        'measure_apply_corrections',
        'measure_undo_corrections',
      ]) {
        const res = await viewer.post(`/api/mixing/tools/${name}`, {
          data: { ...input, dryRun: true },
        })
        expect(res.status(), name).toBe(403)
      }
    } finally {
      await viewer.dispose()
    }
    expect(existsSync(join(dir, 'corrections.json'))).toBe(false)
  })

  test('corrections: applied as one change set, the console holds them, and the undo puts back exactly what was there', async ({
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    const dir = await writeResults(request)
    await write(request, [['/bus/05/mix/fader', -10]])
    const before = await read(request, X32_BUS5)

    const applied = await tool<{
      verified: boolean
      groupId: string
      manual: string[]
    }>(request, 'measure_apply_corrections', {
      roomId: ROOM,
      measurementId: MEASUREMENT,
      speakerIds: ['monitor'],
      userAgreed: true,
      reason: 'hall tuning',
      // The practice mixer's scene has no output delay or polarity.
      apply: { delay: false, polarity: false },
    })
    expect(applied.verified).toBe(true)
    const values = await read(request, X32_BUS5)
    const at = (address: string) => values[X32_BUS5.indexOf(address)]
    expect(at('/bus/05/eq/on')).toBe(true)
    expect(at('/bus/05/eq/1/type')).toBe('PEQ')
    expect(at('/bus/05/eq/1/g')).toBe(-4.5)
    expect(Number(at('/bus/05/eq/1/f'))).toBeCloseTo(125, -1)
    expect(Number(at('/bus/05/eq/1/q'))).toBeGreaterThan(3.5)
    expect(Number(at('/bus/05/eq/1/q'))).toBeLessThan(4.5)
    expect(at('/bus/05/eq/2/type')).toBe('HShv')
    expect(at('/bus/05/eq/2/g')).toBe(2)
    expect(at('/bus/05/eq/3/g')).toBe(0)
    expect(Number(at('/bus/05/mix/fader'))).toBeCloseTo(-12, 0)

    const saved = JSON.parse(
      readFileSync(join(dir, 'corrections.json'), 'utf8'),
    )
    expect(saved.changeSets).toEqual([applied.groupId])
    expect(saved.plans[0].eqPrefix).toBe('/bus/05')
    const log = await (
      await request.get(`/api/mixing/changes?groupId=${applied.groupId}`)
    ).json()
    expect(JSON.stringify(log)).toContain('hall tuning')
    const memory = await tool<{ text?: string }>(request, 'room_memory_get', {
      roomId: ROOM,
    })
    expect(JSON.stringify(memory)).toContain(
      `Applied corrections from measurement ${MEASUREMENT}`,
    )

    // A band someone moved since stays, unless forced.
    await write(request, [['/bus/05/eq/1/g', -3]])
    const undo = await tool<{
      restored: number
      refused: { reason: string }[]
    }>(request, 'measure_undo_corrections', {
      roomId: ROOM,
      measurementId: MEASUREMENT,
    })
    expect(undo.refused.map((r) => r.reason)).toEqual(['changed_since'])
    expect(existsSync(join(dir, 'corrections.json'))).toBe(true)
    const forced = await tool<{ restored: number; refused: unknown[] }>(
      request,
      'measure_undo_corrections',
      { roomId: ROOM, measurementId: MEASUREMENT, force: true },
    )
    expect(forced.refused).toEqual([])
    expect(await read(request, X32_BUS5)).toEqual(before)
    expect(existsSync(join(dir, 'corrections.json'))).toBe(false)
    expect(
      await tool(request, 'measure_undo_corrections', {
        roomId: ROOM,
        measurementId: MEASUREMENT,
      }),
    ).toMatchObject({ restored: 0 })
  })

  test('routing: only the speaker under test plays, as one change set, put back exactly; an interrupted one is put back before the next', async ({
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    // The monitor bus up, the stimulus channel down: an agent may not raise it.
    await write(request, [
      ['/bus/05/mix/on', true],
      ['/bus/05/mix/fader', -5],
      ['/ch/20/mix/fader', -90],
    ])
    const before = await read(request, PRACTICE)
    const monitor = {
      roomId: ROOM,
      speakerId: 'monitor',
      stimulusChannel: 20,
    }

    const agent = await route(request, { ...monitor, source: 'ai' })
    expect(agent.status(), await agent.text()).toBe(400)
    expect((await agent.json()).error).toContain('may raise a level')
    expect(await read(request, PRACTICE)).toEqual(before)

    const res = await route(request, monitor)
    expect(res.status(), await res.text()).toBe(200)
    const first = (await res.json()).data as {
      groupId: string
      routing: { bus: number; feed: string }
      muted: string[]
      changed: number
    }
    expect(first.routing).toMatchObject({ bus: 5 })
    expect(first.muted).toContain('Main LR')
    const values = await read(request, PRACTICE)
    const at = (address: string) => values[PRACTICE.indexOf(address)]
    expect(at('/ch/20/config/name')).toBe('TEST SIG')
    expect(at('/ch/20/mix/fader')).toBe(0)
    expect(at('/ch/20/mix/on')).toBe(true)
    expect(at('/ch/20/mix/st')).toBe(false)
    expect(at('/ch/20/mix/05/on')).toBe(true)
    expect(at('/ch/20/mix/05/level')).toBe(0)
    expect(at('/ch/20/mix/01/on')).toBe(false)
    expect(at('/bus/05/eq/on')).toBe(false)
    expect(at('/main/st/mix/on')).toBe(false)
    const log = await (
      await request.get(`/api/mixing/changes?groupId=${first.groupId}`)
    ).json()
    expect(JSON.stringify(log)).toContain('Measurement routing: Monitor')

    // Never put back (the server stopped mid-sweep): the next measurement puts it back first.
    const next = await route(request, {
      ...monitor,
      speakerId: 'main-l',
      muteOtherSources: true,
    })
    expect(next.status(), await next.text()).toBe(200)
    const second = (await next.json()).data as {
      groupId: string
      earlier: string
      routing: { feed: string }
    }
    expect(second.earlier).toContain('monitor')
    expect(second.routing.feed).toContain('pan -100')
    const left = await read(request, PRACTICE)
    expect(left[PRACTICE.indexOf('/ch/20/mix/st')]).toBe(true)
    expect(left[PRACTICE.indexOf('/ch/20/mix/05/on')]).toBe(
      before[PRACTICE.indexOf('/ch/20/mix/05/on')],
    )
    expect(left[PRACTICE.indexOf('/bus/05/mix/on')]).toBe(false)

    const back = await restore(request, second.groupId)
    expect(back.refused).toEqual([])
    expect(back.restored).toBeGreaterThan(0)
    expect(await read(request, PRACTICE)).toEqual(before)
    // Nothing pending any more: the first routing is not undone twice.
    expect(await restore(request, first.groupId)).toMatchObject({ restored: 0 })

    // The band feeds the main: muting more than three strips needs the user's yes.
    const band = await route(request, { ...monitor, speakerId: 'main-l' })
    expect(band.status(), await band.text()).toBe(400)
    expect((await band.json()).error).toContain('muteOtherSources')
    expect(await read(request, PRACTICE)).toEqual(before)
  })

  test('an XR18: corrections leave delay and polarity to the user and go back exactly; the routing plays the USB return and goes back', async ({
    request,
  }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    await connect(request, {
      kind: 'xair',
      host: '127.0.0.1',
      port: emulator.port,
    })
    await writeResults(request)
    const bus = [
      '/bus/5/eq/on',
      '/bus/5/eq/mode',
      '/bus/5/eq/1/g',
      '/bus/5/eq/2/type',
      '/bus/5/mix/fader',
    ]
    await write(request, [
      ['/bus/5/mix/on', true],
      ['/bus/5/mix/fader', -10],
    ])
    const before = await read(request, bus)
    const applied = await tool<{ verified: boolean; manual: string[] }>(
      request,
      'measure_apply_corrections',
      {
        roomId: ROOM,
        measurementId: MEASUREMENT,
        speakerIds: ['monitor'],
        userAgreed: true,
      },
    )
    expect(applied.verified).toBe(true)
    expect(applied.manual.join(' ')).toContain('no output delay or polarity')
    expect(await read(request, bus)).toEqual([true, 'PEQ', -4.5, 'HShv', -12])
    await tool(request, 'measure_undo_corrections', {
      roomId: ROOM,
      measurementId: MEASUREMENT,
    })
    expect(await read(request, bus)).toEqual(before)

    const strip = [
      '/ch/12/config/name',
      '/ch/12/preamp/rtnsw',
      '/ch/12/mix/fader',
      '/ch/12/mix/lr',
      '/ch/12/mix/05/level',
      '/ch/12/mix/01/level',
      '/bus/5/eq/on',
      '/lr/mix/on',
    ]
    const routed = await read(request, strip)
    const res = await route(request, {
      roomId: ROOM,
      speakerId: 'monitor',
      stimulusChannel: 12,
    })
    expect(res.status(), await res.text()).toBe(200)
    const routing = (await res.json()).data as {
      groupId: string
      stimulus: { playbackChannel: number }
    }
    expect(routing.stimulus.playbackChannel).toBeGreaterThan(0)
    const during = await read(request, strip)
    expect(during).toEqual(['TEST SIG', true, 0, false, 0, -90, false, false])
    await restore(request, routing.groupId)
    expect(await read(request, strip)).toEqual(routed)
  })
})
