import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * A real OSC connection: an XR18 emulator on UDP (this machine) stands in for
 * the console. The server finds it by its address, connects, reads its
 * strips, writes a change the emulator takes, follows a change another app
 * makes on it (/xremote), and reconnects when it goes away and comes back.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator

async function startEmulator(port?: number) {
  const started = await startXr18Emulator({ ip: '127.0.0.1', port: port ?? 0 })
  started.mixer.send('/ch/01/config/name', 'Pastor')
  started.mixer.send('/ch/02/config/name', 'Choir')
  started.mixer.send('/ch/02/mix/on', 1)
  return started
}

async function status(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/status')).json()).data
}

async function channel(request: APIRequestContext, number: number) {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  return (await res.json()).data.channels[number - 1]
}

test.describe('Mixing: an X Air console over OSC', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startEmulator()
    // The desk's moves are logged only while someone watches (CH-259).
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-xair', seconds: 600 },
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-xair', seconds: 0 },
    })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('finds the console at an address', async ({ request }) => {
    const res = await request.post('/api/mixing/discover', {
      data: { host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
    expect((await res.json()).data).toEqual([
      expect.objectContaining({
        kind: 'xair',
        host: '127.0.0.1',
        port: emulator.port,
        model: 'XR18',
      }),
    ])
  })

  test('connects and reads its channels', async ({ request }) => {
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect((await res.json()).data).toMatchObject({
      state: 'connected',
      console: { kind: 'xair', model: 'XR18', firmware: '1.26' },
    })
    const state = (await (await request.get('/api/mixing/state')).json()).data
    expect(state.channels).toHaveLength(16)
    expect(state.buses).toHaveLength(6)
    expect(state.buses[0].id).toBe('bus/1')
    expect(state.main.id).toBe('lr')
    expect(state.channels[0]).toMatchObject({ name: 'Pastor', on: false })
    expect(state.channels[1]).toMatchObject({ name: 'Choir', on: true })
  })

  test('writes a change the console takes', async ({ request }) => {
    const res = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          { target: { kind: 'channel', number: 2 }, param: 'on', value: false },
          {
            target: { kind: 'channel', number: 2 },
            param: 'level',
            value: -10,
          },
          {
            target: { kind: 'send', channel: 2, bus: 3 },
            param: 'level',
            value: -5,
          },
        ],
      },
    })
    expect(res.status()).toBe(200)
    const { applied } = (await res.json()).data
    expect(applied[0]).toMatchObject({ before: true, after: false })
    expect(emulator.mixer.scene.get('/ch/02/mix')?.[0]).toBe('OFF')
    expect(Number(emulator.mixer.scene.get('/ch/02/mix')?.[1])).toBeCloseTo(
      -10,
      0,
    )
    expect(Number(emulator.mixer.scene.get('/ch/02/mix/03')?.[0])).toBeCloseTo(
      -5,
      0,
    )
    expect(await channel(request, 2)).toMatchObject({ on: false })

    const noSwitch = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          {
            target: { kind: 'send', channel: 2, bus: 3 },
            param: 'on',
            value: false,
          },
        ],
      },
    })
    expect(noSwitch.status()).toBe(400)
  })

  test('follows a change made on the console by another app', async ({
    request,
  }) => {
    const otherApp = new OscClient('127.0.0.1', emulator.port)
    await otherApp.bind()
    try {
      otherApp.send('/ch/01/mix/on', 1)
      otherApp.sendFloat('/ch/01/mix/fader', 0.75) // 0 dB
      await expect
        .poll(() => channel(request, 1), { timeout: 10_000 })
        .toMatchObject({ on: true, level: 0 })
    } finally {
      otherApp.close()
    }
  })

  test("a solo pressed on the console is the desk's own state: never logged, locked or undone", async ({
    request,
  }) => {
    const newest = async () =>
      (await (await request.get('/api/mixing/changes?limit=50')).json()).data
        .changes as {
        id: number
        change: { target: { kind: string; number?: number }; param: string }
      }[]
    const lockKeys = async () =>
      (
        (await (await request.get('/api/mixing/locks')).json()).data as {
          key: string
        }[]
      ).map((lock) => lock.key)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    const before = (await newest())[0]?.id ?? 0
    // A strip Church Hub hasn't just written (its echo would be ours), moved somewhere it isn't: 0.5 is -10 dB.
    const fader =
      Math.abs((await channel(request, 3)).level + 10) < 1 ? 0.3 : 0.5
    const desk = new OscClient('127.0.0.1', emulator.port)
    await desk.bind()
    try {
      desk.send('/-stat/solosw/03', 1)
      desk.send('/-stat/solo', 1)
      // A fader moved after it: once its change is in, the solo's reports were read too.
      desk.sendFloat('/ch/03/mix/fader', fader)
      await expect
        .poll(lockKeys, { timeout: 10_000 })
        .toContain('channel:3:level')
    } finally {
      desk.close()
    }
    // The desk's knob turn is logged once it stops: the solo before it would be too.
    const since = async () => (await newest()).filter((c) => c.id > before)
    await expect
      .poll(
        async () =>
          (await since()).some(
            (c) => c.change.target.number === 3 && c.change.param === 'level',
          ),
        { timeout: 10_000 },
      )
      .toBe(true)
    expect(
      (await since()).filter(
        (c) =>
          c.change.target.kind === 'console' || c.change.param.includes('stat'),
      ),
    ).toEqual([])
    expect((await lockKeys()).filter((key) => key.includes('stat'))).toEqual([])
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test('reconnects when the console comes back', async ({ request }) => {
    test.setTimeout(60_000)
    const port = emulator.port
    await emulator.close()
    await expect
      .poll(async () => (await status(request)).state, { timeout: 20_000 })
      .toBe('reconnecting')
    expect((await status(request)).error).toBe('no_answer')
    const refused = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          { target: { kind: 'channel', number: 1 }, param: 'on', value: false },
        ],
      },
    })
    expect(refused.status()).toBe(409)

    emulator = await startEmulator(port)
    await expect
      .poll(async () => (await status(request)).state, { timeout: 20_000 })
      .toBe('connected')
    // Read again on reconnect: the new console's own strips.
    expect(await channel(request, 2)).toMatchObject({ name: 'Choir', on: true })
  })
})
