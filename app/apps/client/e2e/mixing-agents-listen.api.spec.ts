import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import {
  type BandPart,
  bandPrints,
  LISTEN_SECONDS,
} from './helpers/part-of-band'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * An agent listens to one channel on its own, or to what the mixer sends each speaker (CH-413, `audio_listen`). The
 * practice mixer sends another part of its band to every bus and the main, and what comes back is measured to be the
 * right one. Listening sets only what the computer gets over USB: the outputs, faders, sends and the operator's solo
 * stay as they were, and the USB goes back when it ends, is stopped, gives way to a recording, or Church Hub crashes.
 * What the console can't give on its own is said, never replaced by another sound.
 */

test.describe.configure({ mode: 'serial' })

const pad = (n: number) => String(n).padStart(2, '0')
const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

const call = (request: APIRequestContext, name: string, data: object = {}) =>
  request.post(`/api/mixing/tools/${name}`, { data })

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await call(request, name, data)
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

type Value = string | number | boolean
const set = (request: APIRequestContext, values: Record<string, Value>) =>
  tool(request, 'osc_set_parameter', {
    params: Object.entries(values).map(([address, value]) => ({
      address,
      value,
    })),
  })
async function read(request: APIRequestContext, addresses: string[]) {
  const values = await tool<{ address: string; value: Value }[]>(
    request,
    'osc_get_parameter',
    { address: addresses },
  )
  return Object.fromEntries(values.map((v) => [v.address, v.value]))
}

interface Listened {
  captureId: string
  seconds: number
  from: string
  listeningTo: { track: number; what: string; usb?: number; point: string }[]
  missing: string[]
  warnings: string[]
  setForThis: string
}

const listen = (
  request: APIRequestContext,
  sources: object[],
  more: object = {},
) =>
  tool<Listened>(request, 'audio_listen', {
    sources,
    seconds: LISTEN_SECONDS,
    ...more,
  })

const CARD = ['1-8', '9-16', '17-24', '25-32'].map(
  (block) => `/config/routing/CARD/${block}`,
)
/** What people hear, and the operator's solo: nothing here may move while an agent listens. */
const HEARD = [
  ...range(16).flatMap((n) => [
    `/outputs/main/${pad(n)}/src`,
    `/outputs/main/${pad(n)}/pos`,
    `/outputs/p16/${pad(n)}/src`,
    `/outputs/p16/${pad(n)}/pos`,
    `/ch/${pad(n)}/mix/on`,
    `/ch/${pad(n)}/mix/fader`,
    `/ch/${pad(n)}/mix/st`,
    `/ch/${pad(n)}/mix/01/level`,
    `/-stat/solosw/${pad(n)}`,
  ]),
  ...range(6).flatMap((n) => [
    `/outputs/aux/${pad(n)}/src`,
    `/bus/${pad(n)}/mix/fader`,
    `/bus/${pad(n)}/mix/on`,
  ]),
  '/main/st/mix/fader',
  '/main/st/mix/on',
  '/config/solo/level',
]

/** Each bus and the main carry one channel alone: another sound on every output. */
const SENDS: Record<number, number> = { 1: 5, 3: 8, 5: 1 }
const MAIN_CHANNEL = 6
const mixOfOneEach = (): Record<string, Value> => ({
  ...Object.fromEntries(
    range(16).flatMap((n): [string, Value][] => [
      [`/ch/${pad(n)}/mix/on`, true],
      [`/ch/${pad(n)}/mix/fader`, 0],
      [`/ch/${pad(n)}/mix/pan`, 0],
      [`/ch/${pad(n)}/mix/st`, n === MAIN_CHANNEL],
      ...Object.entries(SENDS).flatMap(([bus, from]): [string, Value][] => [
        [`/ch/${pad(n)}/mix/${pad(Number(bus))}/on`, n === from],
        [`/ch/${pad(n)}/mix/${pad(Number(bus))}/level`, n === from ? 0 : -90],
      ]),
    ]),
  ),
})

test.describe('Mixing agents: listening to one channel or speaker (practice mixer)', () => {
  let partsIn: (captureId: string) => Promise<(BandPart | 'silence' | null)[]>
  let room = ''

  test.beforeAll(async ({ request }) => {
    test.setTimeout(120_000)
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    await set(request, mixOfOneEach())
    // The operator has the snare soloed on their headphones.
    await set(request, { '/-stat/solosw/02': true })
    partsIn = await bandPrints(request)
  })

  test.afterAll(async ({ request }) => {
    await call(request, 'broadcast_enable', { enabled: false })
    if (room)
      await call(request, 'room_delete', { roomId: room, confirm: true })
    await request.post('/api/mixing/disconnect')
  })

  test('the buses and the main come back as what each one sends, all at once, with nothing set', async ({
    request,
  }) => {
    const before = await read(request, [...HEARD, ...CARD])
    const heard = await listen(request, [
      { bus: 1 },
      { bus: 3 },
      { bus: 5 },
      { main: true },
    ])
    expect(heard.missing).toEqual([])
    expect(heard.setForThis).toBe('Nothing.')
    expect(heard.listeningTo.map((t) => t.what)).toEqual([
      expect.stringMatching(/^Bus 1 .*as it leaves the mixer/),
      expect.stringMatching(/^Bus 3 .*as it leaves the mixer/),
      expect.stringMatching(/^Bus 5 .*as it leaves the mixer/),
      expect.stringMatching(/^Main L, as it leaves the mixer/),
      expect.stringMatching(/^Main R, as it leaves the mixer/),
    ])
    expect(await partsIn(heard.captureId)).toEqual([
      'bass',
      'guitar',
      'kick',
      'keys',
      'keys',
    ])
    expect(await read(request, [...HEARD, ...CARD])).toEqual(before)
  })

  test('a channel comes alone after its processing: only a block of USB sends is set for it, and put back', async ({
    request,
  }) => {
    const before = await read(request, [...HEARD, ...CARD])
    const listening = listen(request, [{ channel: 5 }, { channel: 8 }])
    await expect
      .poll(
        async () => (await read(request, CARD))['/config/routing/CARD/9-16'],
      )
      .toBe('P161-8')
    const during = await read(request, [...HEARD, ...CARD])
    expect(during).toEqual({
      ...before,
      '/config/routing/CARD/9-16': 'P161-8',
    })
    const heard = await listening
    expect(heard.listeningTo).toEqual([
      expect.objectContaining({
        what: expect.stringMatching(
          /^Ch 5 .* on its own, after its processing, before the fader$/,
        ),
        point: 'pre-fader',
        usb: 13,
      }),
      expect.objectContaining({ point: 'pre-fader', usb: 16 }),
    ])
    expect(await partsIn(heard.captureId)).toEqual(['bass', 'guitar'])
    expect(await read(request, [...HEARD, ...CARD])).toEqual(before)

    // Listening again straight away, as after a change, isn't held to the agent's pace.
    const again = await listen(request, [{ channel: 1 }], { seconds: 2 })
    expect(again.listeningTo[0]?.point).toBe('pre-fader')
  })

  test('a speaker is heard by its name, as the socket it is plugged into sends it', async ({
    request,
  }) => {
    const made = await tool<{ id: string }>(request, 'room_create', {
      name: 'Listening hall',
      dimensions: { width: 10, length: 15, height: 4 },
      active: true,
    })
    room = made.id
    await tool(request, 'room_set_speaker', {
      roomId: room,
      name: 'Drum monitor',
      output: {
        kind: 'bus',
        number: 3,
        physical: { port: 'aux', number: 3 },
      },
    })
    const heard = await listen(request, [
      { speaker: 'drum monitor' },
      { output: { port: 'local', number: 5 } },
    ])
    expect(heard.missing).toEqual([])
    expect(heard.listeningTo.map((t) => t.what)).toEqual([
      expect.stringMatching(/^What Drum monitor \(Aux out 3\) gets: Bus 3 /),
      expect.stringMatching(/^What Out 5 gets: Bus 5 /),
    ])
    expect(await partsIn(heard.captureId)).toEqual(['guitar', 'kick'])

    const none = await call(request, 'audio_listen', {
      sources: [{ speaker: 'Balcony' }],
    })
    expect(none.status()).toBe(400)
    expect(await none.text()).toContain('Drum monitor')
  })

  test('what no output carries is said, and nothing else is given for it', async ({
    request,
  }) => {
    const before = await read(request, [...HEARD, ...CARD])
    const alone = await call(request, 'audio_listen', {
      sources: [{ matrix: 2 }],
      seconds: 1,
    })
    expect(alone.status()).toBe(409)
    expect(await alone.text()).toContain('no output of the console carries it')

    const partly = await listen(request, [{ bus: 15 }, { bus: 1 }], {
      seconds: 1,
    })
    expect(partly.listeningTo).toHaveLength(1)
    expect(partly.listeningTo[0]?.what).toContain('Bus 1')
    expect(partly.missing).toEqual([
      expect.stringMatching(/^Bus 15.*never changes an output/),
    ])
    expect(await read(request, [...HEARD, ...CARD])).toEqual(before)

    for (const sources of [
      [{}],
      [{ bus: 1, channel: 2 }],
      [{ bus: 1, point: 'socket' }],
    ]) {
      const res = await call(request, 'audio_listen', { sources })
      expect(res.status(), JSON.stringify(sources)).toBe(400)
    }
  })

  test('a listen that is stopped, or that a recording interrupts, puts the USB back at once', async ({
    request,
  }) => {
    test.setTimeout(90_000)
    const before = await read(request, CARD)
    const listeningNow = () =>
      expect
        .poll(async () => (await read(request, CARD))[CARD[1] as string])
        .toBe('P161-8')

    const stopped = call(request, 'audio_listen', {
      sources: [{ channel: 5 }],
      seconds: 60,
    }).catch(() => 'closed')
    // The tool runs on the server until its caller hangs up: a second client that goes away.
    await listeningNow()

    // A person's recording doesn't wait for the listen's minute, nor is it refused.
    const started = await tool<{ recording: { id: string } }>(
      request,
      'recording_start',
      { name: 'Over a listen', routing: 'keep' },
    )
    const res = await stopped
    expect(res).not.toBe('closed')
    if (typeof res !== 'string') {
      const { data } = (await res.json()) as { data: Listened }
      expect(data.seconds).toBeLessThan(30)
      expect(data.warnings.join(' ')).toContain('stopped early')
    }
    expect(await read(request, CARD)).toEqual(before)

    // While it records, a listen reads the recording and sets nothing.
    const during = await listen(request, [{ channel: 1 }], { seconds: 1 })
    expect(during.from).toBe('recording')
    expect(during.setForThis).toBe('Nothing.')
    expect(during.listeningTo[0]).toMatchObject({ usb: 1, point: 'socket' })
    await tool(request, 'recording_stop', { recordingId: started.recording.id })
    await tool(request, 'recording_delete', {
      recordingId: started.recording.id,
    })

    // The caller goes away.
    const gone = new AbortController()
    const { cookies } = await request.storageState()
    const url = new URL(
      '/api/mixing/tools/audio_listen',
      (await request.get('/api/mixing/status')).url(),
    )
    const aborted = fetch(url, {
      method: 'POST',
      signal: gone.signal,
      headers: {
        'content-type': 'application/json',
        origin: url.origin,
        cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; '),
      },
      body: JSON.stringify({ sources: [{ channel: 5 }], seconds: 60 }),
    }).catch(() => null)
    await listeningNow()
    gone.abort()
    await aborted
    await expect.poll(() => read(request, CARD)).toEqual(before)
  })

  test('the virtual mixer is listened to by its own parts, and keeps the USB sends it plays', async ({
    request,
  }) => {
    const before = await read(request, CARD)
    const { config } = await tool<{
      config: { output: object } & Record<string, unknown>
    }>(request, 'broadcast_get')
    const strip = (name: string, source: number) => ({
      name,
      source,
      follow: 'alwaysOn',
      strip: { trimDb: 0, faderDb: 0, pan: 0, group: 0 },
      inserts: [],
    })
    await tool(request, 'broadcast_apply', {
      config: {
        ...config,
        channels: [strip('Low', 5), strip('Lead', 8), strip('Hall', 9)],
        profiles: [],
        rules: { scenes: {}, modes: {} },
        output: { ...config.output, target: 'none' },
      },
      reason: 'listening',
    })
    await tool(request, 'broadcast_enable', { enabled: true })
    await expect
      .poll(
        async () =>
          (await tool<{ running: boolean }>(request, 'broadcast_status'))
            .running,
        { timeout: 30_000 },
      )
      .toBe(true)

    const heard = await listen(request, [
      { virtual: 'Low' },
      { virtual: 'Lead' },
      { virtual: 'Master' },
    ])
    expect(heard.from).toBe('virtual')
    const [low, lead, master] = await partsIn(heard.captureId)
    expect([low, lead]).toEqual(['bass', 'guitar'])
    expect(master).not.toBe('silence')

    // It plays USB 5, 8 and 9, so no block of sends is free: the channel comes as its socket, and that is said.
    const channel = await listen(request, [{ channel: 5 }])
    expect(channel.setForThis).toBe('Nothing.')
    expect(channel.listeningTo[0]?.what).toContain(
      'as it comes in, before any processing',
    )
    expect(await partsIn(channel.captureId)).toEqual(['bass'])
    expect(await read(request, CARD)).toEqual(before)

    const both = await call(request, 'audio_listen', {
      sources: [{ virtual: 'Low' }, { channel: 5 }],
    })
    expect(both.status()).toBe(400)
    await tool(request, 'broadcast_enable', { enabled: false })
  })
})

test.describe('Mixing agents: listening on an XR18', () => {
  let emulator: Xr18Emulator
  let partsIn: (captureId: string) => Promise<(BandPart | 'silence' | null)[]>
  const sends = range(18).flatMap((n) => [
    `/routing/usb/${pad(n)}/src`,
    `/routing/usb/${pad(n)}/pos`,
  ])
  /** What the hall and the operator hear. */
  const hall = [
    '/config/solo/source',
    '/-stat/solosw/02',
    '/lr/mix/fader',
    ...range(6).flatMap((n) => [
      `/routing/aux/${pad(n)}/src`,
      `/routing/aux/${pad(n)}/pos`,
      `/bus/${n}/mix/fader`,
      `/ch/${pad(n)}/mix/fader`,
    ]),
  ]
  const onCard = { audioDevice: 'practice' }

  test.beforeAll(async ({ request }) => {
    test.setTimeout(120_000)
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    partsIn = await bandPrints(request)
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
    // As a church has it: every channel named and on its own USB send, the main on the last two.
    await set(request, {
      ...Object.fromEntries(
        range(16).flatMap((n): [string, Value][] => [
          [`/ch/${pad(n)}/config/name`, `Mic ${n}`],
          [`/ch/${pad(n)}/mix/on`, true],
          [`/ch/${pad(n)}/mix/fader`, 0],
          [`/ch/${pad(n)}/mix/pan`, 0],
          [`/ch/${pad(n)}/mix/lr`, n === 6],
          [`/ch/${pad(n)}/mix/02/level`, n === 8 ? 0 : -90],
          [`/routing/usb/${pad(n)}/src`, n - 1],
          [`/routing/usb/${pad(n)}/pos`, 'AIN'],
        ]),
      ),
      '/bus/2/mix/on': true,
      '/bus/2/mix/fader': 0,
      '/lr/mix/on': true,
      '/lr/mix/fader': 0,
      '/routing/usb/17/src': 36,
      '/routing/usb/17/pos': 'POST',
      '/routing/usb/18/src': 37,
      '/routing/usb/18/pos': 'POST',
      '/routing/aux/02/src': 27,
      '/routing/aux/02/pos': 'POST',
      '/-stat/solosw/02': true,
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator?.close()
  })

  test('a channel, a monitor and the main come back as themselves; only USB sends are set, and put back', async ({
    request,
  }) => {
    const before = await read(request, [...sends, ...hall])
    const listening = listen(
      request,
      [{ channel: 5 }, { output: { port: 'aux', number: 2 } }, { main: true }],
      onCard,
    )
    await expect
      .poll(async () => (await read(request, sends))['/routing/usb/15/src'])
      .toBe(27)
    const during = await read(request, [...sends, ...hall])
    expect(during).toEqual({
      ...before,
      '/routing/usb/16/src': 4,
      '/routing/usb/16/pos': 'PRE',
      '/routing/usb/15/src': 27,
      '/routing/usb/15/pos': 'POST',
    })
    const heard = await listening
    expect(heard.missing).toEqual([])
    expect(heard.listeningTo.map((t) => [t.usb, t.point])).toEqual([
      [16, 'pre-fader'],
      [15, 'mix'],
      [17, 'mix'],
      [18, 'mix'],
    ])
    expect(heard.listeningTo[1]?.what).toMatch(/^What Aux out 2 gets: Bus 2/)
    expect(await partsIn(heard.captureId)).toEqual([
      'bass',
      'guitar',
      'keys',
      'keys',
    ])
    expect(await read(request, [...sends, ...hall])).toEqual(before)
  })

  test('a matrix, which an XR18 has none of, is refused in words', async ({
    request,
  }) => {
    const res = await call(request, 'audio_listen', {
      sources: [{ matrix: 1 }],
      ...onCard,
    })
    expect(res.status()).toBe(400)
    expect(await res.text()).toContain('no matrices')
  })
})

test.describe('Mixing agents: Church Hub crashes while an agent listens', () => {
  const server = new ExtraServer()

  test.afterAll(async () => {
    await server.dispose()
  })

  test('the USB sends go back by themselves when it starts again', async () => {
    test.setTimeout(240_000)
    await server.start()
    const first = await server.adminRequest()
    const connected = await first.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect(connected.status(), await connected.text()).toBe(200)
    const before = await read(first, CARD)
    const listening = call(first, 'audio_listen', {
      sources: [{ channel: 5 }],
      seconds: 60,
    }).catch(() => null)
    await expect
      .poll(async () => (await read(first, CARD))[CARD[1] as string])
      .toBe('P161-8')
    await server.crash()
    await listening

    await server.start()
    const again = await server.adminRequest()
    await expect
      .poll(() => read(again, CARD), { timeout: 30_000 })
      .toEqual(before)
    const { pending } = await tool<{ pending: unknown[] }>(
      again,
      'usb_routing_pending',
    )
    expect(pending).toEqual([])
  })
})
