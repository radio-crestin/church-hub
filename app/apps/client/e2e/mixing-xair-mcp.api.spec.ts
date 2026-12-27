import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { clearStage } from './helpers/clear-stage'
import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * X Air parity of the agents' tools (CH-336), each called through its REST
 * twin (`POST /api/mixing/tools/{name}`, the same function MCP calls) on an
 * XR18 emulator: the routing and console-setup tools need `mixing.setup`
 * for what they write of the console's setup; Listen and Clear solo have
 * tools and are logged; the dedicated tools take the X Air's key source,
 * channel routing, automix, effect choices by word and bus GEQ; the console
 * target reaches any OSC address; and every meter bank reads over MCP.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface Change {
  reason: string | null
  change: { target: { kind: string }; param: string; value: unknown }
  after: unknown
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

async function value(request: APIRequestContext, address: string) {
  const data = await tool<{ value: string | number }[]>(
    request,
    'osc_get_parameter',
    { address },
  )
  return data[0]?.value
}

async function changes(request: APIRequestContext): Promise<Change[]> {
  const res = await request.get('/api/mixing/changes?limit=50')
  expect(res.status()).toBe(200)
  return (await res.json()).data.changes
}

/** A person who mixes (`mixing.control`) but may not change the console's setup. */
async function mixerOnly(request: APIRequestContext, baseURL: string) {
  const userId = await createUser(request, ['mixing.view', 'mixing.control'])
  const token = await loginToken(baseURL, userId)
  return (path: string, body: object) =>
    rawRequest(baseURL, path, {
      method: 'POST',
      headers: {
        Cookie: `user_auth=${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
}

test.describe('Mixing: X Air parity of the agents tools (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/listen')
    await request.post('/api/mixing/tools/usb_routing_restore', {
      data: { discard: true },
    })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('the new tools and fields are in the OpenAPI docs', async ({
    request,
  }) => {
    const spec = await (await request.get('/api/openapi.json')).json()
    const input = (name: string) =>
      spec.paths[`/api/mixing/tools/${name}`]?.post?.requestBody?.content[
        'application/json'
      ]?.schema
    expect(input('mixing_listen')?.properties).toHaveProperty('strip')
    expect(input('mixing_clear_solo')).toBeTruthy()
    expect(input('mixing_compressor')?.properties).toHaveProperty('keysrc')
    expect(input('mixing_eq')?.properties).toHaveProperty('geq')
    expect(
      input('mixing_channels')?.properties.channels.items.properties,
    ).toHaveProperty('automix')
  })

  test('the routing tools write USB routing only with mixing.setup', async ({
    request,
    baseURL,
  }) => {
    const call = await mixerOnly(request, baseURL as string)
    const playback = { preset: 'playback', channels: [1] }
    const dry = await tool<{ changes: { address: string }[] }>(
      request,
      'usb_routing_set',
      { ...playback, dryRun: true },
    )
    expect(dry.changes.length).toBeGreaterThan(0)
    // A dry run changes nothing: it is anyone's.
    const looked = await call('/api/mixing/tools/usb_routing_set', {
      ...playback,
      dryRun: true,
    })
    expect(looked.status, looked.body).toBe(200)

    const refused = await call('/api/mixing/tools/usb_routing_set', playback)
    expect(refused.status, refused.body).toBe(403)
    expect(refused.body).toContain('mixing.setup')
    const address = dry.changes[0]?.address as string
    const before = await value(request, address)

    await tool(request, 'usb_routing_set', playback)
    const restore = await call('/api/mixing/tools/usb_routing_restore', {})
    expect(restore.status, restore.body).toBe(403)
    const back = await tool<{ complete: boolean }>(
      request,
      'usb_routing_restore',
    )
    expect(back.complete).toBe(true)
    expect(await value(request, address)).toBe(before)

    const monitor = await call('/api/mixing/tools/monitor_routing_apply', {
      mix: { kind: 'bus', number: 2 },
    })
    expect(monitor.status, monitor.body).toBe(403)
    const status = await tool<{ routings: unknown[] }>(
      request,
      'monitor_routing_status',
    )
    expect(status.routings).toEqual([])
  })

  test('Listen and Clear solo have tools, and are logged', async ({
    request,
    baseURL,
  }) => {
    await tool(request, 'osc_set_parameter', {
      params: [{ address: '/-stat/solosw/02', value: 'ON' }],
    })
    const listening = await tool<{ strip: string; clearedSolos: string[] }>(
      request,
      'mixing_listen',
      { strip: 'ch/05' },
    )
    expect(listening.strip).toBe('ch/05')
    expect(await value(request, '/-stat/solosw/05')).toBe(true)
    expect(await value(request, '/-stat/solosw/02')).toBe(false)
    let log = await changes(request)
    expect(
      log.some(
        (c) =>
          c.reason?.startsWith('Listen:') &&
          c.change.param === '/-stat/solosw/05',
      ),
    ).toBe(true)

    const stopped = await tool<{ restoreFailed: string[] }>(
      request,
      'mixing_listen',
      { stop: true },
    )
    expect(stopped.restoreFailed).toEqual([])
    expect(await value(request, '/-stat/solosw/05')).toBe(false)
    expect(await value(request, '/-stat/solosw/02')).toBe(true)

    const cleared = await tool<{ cleared: number }>(
      request,
      'mixing_clear_solo',
    )
    expect(cleared.cleared).toBe(1)
    expect(await value(request, '/-stat/solosw/02')).toBe(false)
    log = await changes(request)
    expect(
      log.some(
        (c) =>
          c.reason === 'Clear solo' && c.change.param === '/-stat/solosw/02',
      ),
    ).toBe(true)

    // PFL / AFL is the console's solo setting: a person who only mixes may listen, not set it.
    const call = await mixerOnly(request, baseURL as string)
    const withMode = await call('/api/mixing/tools/mixing_listen', {
      strip: 'ch/05',
      mode: 'afl',
    })
    expect(withMode.status, withMode.body).toBe(403)
    const overRest = await call('/api/mixing/listen', {
      strip: 'ch/05',
      mode: 'afl',
    })
    expect(overRest.status, overRest.body).toBe(403)
    expect(await value(request, '/-stat/solosw/05')).toBe(false)
    const plain = await call('/api/mixing/tools/mixing_listen', {
      strip: 'ch/05',
    })
    expect(plain.status, plain.body).toBe(200)
    const cleared2 = await call('/api/mixing/console/clear-solo', {})
    expect(cleared2.status, cleared2.body).toBe(200)
    expect(await value(request, '/-stat/solosw/05')).toBe(false)
  })

  test("the dedicated tools take the X Air's key source, channel routing, automix, effect choices by word and bus GEQ", async ({
    request,
    baseURL,
  }) => {
    await tool(request, 'mixing_compressor', {
      target: 'channel:2',
      keysrc: 'Ch05',
    })
    expect(await value(request, '/ch/02/dyn/keysrc')).toBe('Ch05')

    await tool(request, 'mixing_channels', {
      channels: [
        {
          target: 'channel:3',
          lr: false,
          insrc: 'In07',
          rtnsrc: 'U05',
          rtnsw: true,
          rtntrim: -3,
          automix: { group: 'X', weight: 2 },
        },
      ],
    })
    expect(await value(request, '/ch/03/mix/lr')).toBe(false)
    expect(await value(request, '/ch/03/config/insrc')).toBe('In07')
    expect(await value(request, '/ch/03/config/rtnsrc')).toBe('U05')
    expect(await value(request, '/ch/03/preamp/rtnsw')).toBe(true)
    expect(await value(request, '/ch/03/preamp/rtntrim')).toBe(-3)
    expect(await value(request, '/ch/03/automix/group')).toBe('X')
    expect(await value(request, '/ch/03/automix/weight')).toBe(2)

    // A choice by its word is written as the effect's index for it.
    await tool(request, 'mixing_fx', {
      number: 2,
      type: 'DLY',
      params: { '4': '3/2', '1': 40 },
    })
    expect(await value(request, '/fx/2/type')).toBe('DLY')
    expect((await emulator.mixer.request('/fx/2/par/04')).args[0]).toBe(6)
    const wrongWord = await request.post('/api/mixing/tools/mixing_fx', {
      data: { number: 2, params: { '4': 'fast' } },
    })
    // Which words a setting takes depends on the effect the slot holds as it is written: the console's refusal says them.
    expect(wrongWord.status(), await wrongWord.text()).toBe(200)
    expect((await wrongWord.json()).data.failed.error).toContain(
      'is one of 1/4, 3/8',
    )

    await tool(request, 'mixing_eq', {
      target: 'bus:1',
      mode: 'GEQ',
      geq: { '250': -3, '3k15': 2.5 },
    })
    expect(await value(request, '/bus/1/eq/mode')).toBe('GEQ')
    expect(await value(request, '/bus/1/geq/250')).toBe(-3)
    expect(await value(request, '/bus/1/geq/3k15')).toBe(2.5)
    const noBand = await request.post('/api/mixing/tools/mixing_eq', {
      data: { target: 'bus:1', geq: { '251': 1 } },
    })
    expect(noBand.status(), await noBand.text()).toBe(400)

    // A key source and a channel's input are routing: a person who only mixes may not change them.
    const call = await mixerOnly(request, baseURL as string)
    for (const [name, input] of [
      ['mixing_compressor', { target: 'channel:2', keysrc: 'Ch06' }],
      [
        'mixing_channels',
        { channels: [{ target: 'channel:3', insrc: 'In08' }] },
      ],
      [
        'mixing_channels',
        { channels: [{ target: 'channel:3', rtnsw: false }] },
      ],
    ] as const) {
      const res = await call(`/api/mixing/tools/${name}`, input)
      expect(res.status, `${name}: ${res.body}`).toBe(403)
    }
    const sound = await call('/api/mixing/tools/mixing_channels', {
      channels: [{ target: 'channel:3', lr: true, automix: { weight: 0 } }],
    })
    expect(sound.status, sound.body).toBe(200)
  })

  test('the console target takes a raw OSC address: every console-wide setting', async ({
    request,
  }) => {
    const spec = await (await request.get('/api/openapi.json')).json()
    const changes =
      spec.paths['/api/mixing/tools/osc_set_parameter'].post.requestBody
        .content['application/json'].schema.properties.changes.items.properties
    expect(changes.target.description).toContain('`console`')
    expect(changes.param.description).toContain('/-prefs/rta/decay')

    await tool(request, 'osc_set_parameter', {
      changes: [{ target: 'console', param: '/-prefs/rta/decay', value: 4 }],
    })
    expect(Number(await value(request, '/-prefs/rta/decay'))).toBeCloseTo(4, 0)
  })

  test("osc_get_meters reads the X Air's other banks: inputs, USB, effects, outputs, automix, DCAs", async ({
    request,
  }) => {
    type Meters = {
      meters: Record<string, { channel: string; flag: string | null }[]>
    }
    // Each bank comes on its own, and one may be later: a read has them all.
    emulator.lateBanks.set('/meters/8', 400).set('/meters/6', 400)
    const all = await tool<Meters>(request, 'osc_get_meters', {
      category: 'console',
    })
    expect(Object.keys(all.meters).sort()).toEqual(
      ['automix', 'dca', 'fx', 'inputs', 'outputs'].sort(),
    )
    const channels = (bank: string) =>
      all.meters[bank]?.map((m) => m.channel) ?? []
    expect(channels('inputs')).toEqual(
      expect.arrayContaining(['in/01', 'usbin/18']),
    )
    expect(channels('fx')).toEqual(
      expect.arrayContaining(['fx/1/in/L', 'fx/4/out/R']),
    )
    expect(channels('fx').some((c) => c.includes('/rtn/'))).toBe(false)
    expect(channels('outputs')).toEqual(
      expect.arrayContaining(['out/lr/L', 'out/usb/01', 'out/phones/R']),
    )
    expect(channels('dca')).toEqual(['dca/1', 'dca/2', 'dca/3', 'dca/4'])
    expect(all.meters.automix?.every((m) => m.flag === null)).toBe(true)

    const dcas = await tool<Meters>(request, 'osc_get_meters', {
      category: 'console_dca',
    })
    expect(Object.keys(dcas.meters)).toEqual(['dca'])
    // The strips' meters stay apart from the console's other banks.
    const strips = await tool<Meters>(request, 'osc_get_meters', {})
    expect(Object.keys(strips.meters).sort()).toEqual([
      'all_levels',
      'gate_comp_gr',
    ])
    expect(
      Object.values(strips.meters)
        .flat()
        .some((m) => m.channel.startsWith('usbin/')),
    ).toBe(false)
    const rest = await request.get('/api/mixing/meters?category=console_in')
    expect(rest.status()).toBe(200)
    expect(Object.keys((await rest.json()).data.meters)).toEqual(['inputs'])
    // An agent's read keeps them streaming a few seconds, then they stop: the next spec finds them off.
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/mixing/meters/streaming')).json())
            .data.console,
        { timeout: 20_000 },
      )
      .toBe(false)
  })
})

test.describe('Mixing: applying a console setup needs mixing.setup (practice mixer)', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await clearStage(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('a person who only mixes is refused, one who sets up applies it', async ({
    request,
    baseURL,
  }) => {
    // An X32 has no other meter banks to read.
    const noBanks = await request.post('/api/mixing/tools/osc_get_meters', {
      data: { category: 'console' },
    })
    expect(noBanks.status(), await noBanks.text()).toBe(400)

    const { setupId } = await tool<{ setupId: string }>(
      request,
      'console_setup_plan',
      { reorder: false },
    )
    const call = await mixerOnly(request, baseURL as string)
    const refused = await call('/api/mixing/tools/console_setup_apply', {
      setupId,
    })
    expect(refused.status, refused.body).toBe(403)
    expect(refused.body).toContain('mixing.setup')
    const applied = await tool<{ status: string }>(
      request,
      'console_setup_apply',
      { setupId },
    )
    expect(applied.status).toBe('applied')
    await tool(request, 'console_setup_undo', { setupId })
  })
})
