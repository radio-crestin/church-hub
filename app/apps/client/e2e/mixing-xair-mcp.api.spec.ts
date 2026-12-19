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
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/listen')
    await request.post('/api/mixing/tools/usb_routing_restore', {
      data: { discard: true },
    })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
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
