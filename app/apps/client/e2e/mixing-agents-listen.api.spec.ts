import { createSocket } from 'node:dgram'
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

import { ExtraServer } from './helpers/extra-server'
import { startFakeObsSync } from './helpers/fake-obs-sync'
import {
  bandPrints,
  LISTEN_SECONDS,
  type PartsIn,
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

/** The tools as an agent on this computer calls them, not a person in the app. */
async function asAgent(request: APIRequestContext) {
  const res = await request.get('/api/mixing/agents/connection')
  expect(res.status(), await res.text()).toBe(200)
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${(await res.json()).data.token}`,
      'X-Church-Hub-Agent': 'claude-code',
    },
  })
}

/** Every way an agent has to change what the headphones play, the solo loop's own `listen` aside. */
const ONTO_THE_PHONES: [string, object][] = [
  ['audio_listen', { sources: [{ solo: 'ch/05' }], seconds: 1 }],
  ['mixing_listen', { strip: 'ch/05' }],
  ['mixing_clear_solo', {}],
  ['osc_set_parameter', { address: '/-stat/solosw/05', value: true }],
  [
    'osc_set_parameter',
    {
      changes: [
        {
          target: 'console',
          param: '/config/solo/mute',
          value: true,
        },
      ],
    },
  ],
  ['osc_set_live', { address: '/-stat/solosw/02', value: false }],
]

interface Listened {
  captureId: string
  seconds: number
  from: string
  listeningTo: { track: number; what: string; usb?: number; point: string }[]
  missing: string[]
  warnings: string[]
  setForThis: string
}

/** Every solo switch of an X32, and how its solo bus is set: all back as they were after a listen. */
const SOLOS = [
  ...range(80).map((n) => `/-stat/solosw/${pad(n)}`),
  '/config/solo/chmode',
  '/config/solo/busmode',
  '/config/solo/mute',
]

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
const SENDS: Record<number, number> = { 1: 3, 3: 5, 5: 1 }
const MAIN_CHANNEL = 2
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
  let partsIn: PartsIn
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
    expect(await partsIn(request, heard.captureId)).toEqual([
      'hihat',
      'bass',
      'kick',
      'snare',
      'snare',
    ])
    expect(await read(request, [...HEARD, ...CARD])).toEqual(before)
  })

  test('a channel comes alone after its processing: only a block of USB sends is set for it, and put back', async ({
    request,
  }) => {
    const before = await read(request, [...HEARD, ...CARD])
    const listening = listen(request, [{ channel: 3 }, { channel: 5 }])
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
          /^Ch 3 .* on its own, after its processing, before the fader$/,
        ),
        point: 'pre-fader',
        usb: 11,
      }),
      expect.objectContaining({ point: 'pre-fader', usb: 13 }),
    ])
    expect(await partsIn(request, heard.captureId)).toEqual(['hihat', 'bass'])
    expect(await read(request, [...HEARD, ...CARD])).toEqual(before)

    // Listening again straight away, as after a change, isn't held to the agent's pace.
    const again = await listen(request, [{ channel: 1 }], { seconds: 2 })
    expect(again.listeningTo[0]?.point).toBe('pre-fader')
  })

  test('a listen leaves no change behind: Undo still takes back what someone did before it', async ({
    request,
  }) => {
    const newest = async () => {
      const res = await request.get('/api/mixing/changes?limit=1')
      return (await res.json()).data.changes[0] as { id: number }
    }
    await set(request, { '/ch/13/mix/fader': -7 })
    const { id } = await newest()
    const before = await read(request, [...HEARD, ...CARD])
    const usb = await listen(request, [{ channel: 13 }], { seconds: 1 })
    expect(usb.setForThis).toContain('put back')
    expect((await newest()).id).toBe(id)
    await listen(request, [{ solo: 'ch/05' }], {
      seconds: 1,
      personAgreed: true,
    })
    expect((await newest()).id).toBe(id)
    expect(await read(request, [...HEARD, ...CARD])).toEqual(before)

    await tool(request, 'osc_undo_change', { changeId: id })
    expect(await read(request, ['/ch/13/mix/fader'])).not.toEqual({
      '/ch/13/mix/fader': -7,
    })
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
    expect(await partsIn(request, heard.captureId)).toEqual(['bass', 'kick'])

    const none = await call(request, 'audio_listen', {
      sources: [{ speaker: 'Balcony' }],
    })
    expect(none.status()).toBe(400)
    expect(await none.text()).toContain('Drum monitor')
  })

  test('through the solo: a channel, a DCA’s group and a bus, one at a time, and the operator’s solos back', async ({
    request,
  }) => {
    test.setTimeout(120_000)
    await set(request, { '/ch/01/grp/dca': 4 })
    const all = [...HEARD, ...CARD, ...SOLOS]
    const before = await read(request, all)

    // The operator has the snare on the headphones: nothing is soloed until the person agrees.
    const buses = await tool<{
      solo: { reachesThisComputer: boolean; soloedNow: string[] }
      askFirst: boolean
    }>(request, 'solo_buses')
    expect(buses.solo).toMatchObject({
      reachesThisComputer: true,
      soloedNow: ['Ch 2'],
    })
    expect(buses.askFirst).toBe(true)
    const asked = await call(request, 'audio_listen', {
      sources: [{ solo: 'ch/05' }],
      seconds: 1,
    })
    expect(asked.status()).toBe(409)
    expect(await asked.text()).toMatch(/Ch 2 soloed.*Ask the person first/)
    expect(await read(request, all)).toEqual(before)

    const agreed = { personAgreed: true }
    const listening = listen(
      request,
      [{ solo: 'ch/05', point: 'pre-fader' }],
      agreed,
    )
    await expect
      .poll(async () => (await read(request, SOLOS))['/-stat/solosw/05'])
      .toBe(true)
    // Only the solos and a block of what the computer gets have moved: no output, fader or send.
    const during = await read(request, all)
    const moved = [...new Set(all)].filter((a) => during[a] !== before[a])
    const block = moved.filter((a) => a.startsWith('/config/routing/CARD/'))
    expect(block).toHaveLength(1)
    expect(during[block[0] as string]).toBe('AUX1-6/Mon')
    expect(moved.filter((a) => a !== block[0]).sort()).toEqual([
      '/-stat/solosw/02',
      '/-stat/solosw/05',
    ])
    const channel = await listening
    expect(channel.listeningTo).toEqual([
      expect.objectContaining({
        what: expect.stringMatching(
          /^Ch 5 .*alone, through the console's solo, before its fader$/,
        ),
        point: 'pre-fader',
      }),
    ])
    expect(await partsIn(request, channel.captureId)).toEqual(['bass'])
    expect(await read(request, all)).toEqual(before)

    const group = await listen(request, [{ solo: 'dca/3' }], agreed)
    expect(await partsIn(request, group.captureId)).toEqual(['kick', 'kick'])
    const bus = await listen(request, [{ solo: 'bus/01' }], agreed)
    expect(await partsIn(request, bus.captureId)).toEqual(['hihat', 'hihat'])
    expect(await read(request, all)).toEqual(before)
  })

  test('a solo that is stopped, or that a recording interrupts, is off at once; one that can’t be heard is refused', async ({
    request,
  }) => {
    test.setTimeout(90_000)
    await set(request, { '/-stat/solosw/02': false })
    const all = [...CARD, ...SOLOS]
    const before = await read(request, all)
    const long = call(request, 'audio_listen', {
      sources: [{ solo: 'ch/03' }],
      seconds: 60,
    }).catch(() => 'closed')
    await expect
      .poll(async () => (await read(request, SOLOS))['/-stat/solosw/03'])
      .toBe(true)
    // Two agents can't take the one solo bus from each other.
    const second = await call(request, 'audio_listen', {
      sources: [{ solo: 'ch/01' }],
      seconds: 1,
      personAgreed: true,
    })
    expect(second.status()).toBe(409)
    expect((await read(request, SOLOS))['/-stat/solosw/03']).toBe(true)

    const { recording } = await tool<{ recording: { id: string } }>(
      request,
      'recording_start',
      { name: 'Over a solo', routing: 'keep' },
    )
    expect(await long).not.toBe('closed')
    expect(await read(request, all)).toEqual(before)
    const whileRecording = await call(request, 'audio_listen', {
      sources: [{ solo: 'ch/03' }],
      seconds: 1,
    })
    expect(whileRecording.status()).toBe(409)
    expect(await whileRecording.text()).toContain('a recording runs')
    await tool(request, 'recording_stop', { recordingId: recording.id })

    await set(request, { '/config/solo/mute': true })
    const muted = await call(request, 'audio_listen', {
      sources: [{ solo: 'ch/03' }],
      seconds: 1,
    })
    expect(muted.status()).toBe(409)
    expect(await muted.text()).toContain('solo bus is muted')
    await set(request, { '/config/solo/mute': false })

    for (const input of [
      { sources: [{ solo: 'ch/03' }, { channel: 1 }] },
      { sources: [{ solo: 'ch/03', point: 'socket' }] },
      { sources: [{ solo: 'ch/77' }] },
    ]) {
      const res = await call(request, 'audio_listen', input)
      expect(res.status(), JSON.stringify(input)).toBe(400)
    }
    expect(await read(request, all)).toEqual(before)
  })

  test('an agent changes nothing on the headphones someone uses, or during a service, until the person agreed', async ({
    request,
  }) => {
    test.setTimeout(120_000)
    const agent = await asAgent(request)
    // Off first, so turning it on is a change to undo.
    await set(request, { '/-stat/solosw/02': false })
    const soloed = await tool<{ groupId: string; applied: { id: number }[] }>(
      request,
      'osc_set_parameter',
      { address: '/-stat/solosw/02', value: true },
    )
    // Undoing someone's solo changes what they hear as much as writing it.
    const undos: [string, object][] = [
      ['osc_undo_change', { changeId: soloed.applied[0]?.id, force: true }],
      ['osc_undo_change', { groupId: soloed.groupId, force: true }],
    ]
    const refuseAll = async (why: string) => {
      const before = await read(request, SOLOS)
      for (const [name, input] of [...ONTO_THE_PHONES, ...undos]) {
        const res = await call(agent, name, input)
        const said = await res.text()
        expect(res.status(), `${name}: ${said}`).toBe(409)
        expect(said, name).toContain(why)
        expect(said, name).toContain('Ask the person first')
      }
      expect(await read(request, SOLOS)).toEqual(before)
    }
    await refuseAll('Ch 2 soloed')

    // With their yes it listens, moves its own listen and ends it; then their solo is back.
    await tool(agent, 'mixing_listen', { strip: 'ch/05', personAgreed: true })
    await tool(agent, 'mixing_listen', { strip: 'ch/03' })
    await tool(agent, 'mixing_listen', { stop: true })
    expect((await read(request, SOLOS))['/-stat/solosw/02']).toBe(true)
    await tool(agent, 'mixing_listen', { strip: 'ch/05', personAgreed: true })
    // Clearing every solo would take the one it remembers for them too.
    expect((await call(agent, 'mixing_clear_solo')).status()).toBe(409)
    expect((await read(request, SOLOS))['/-stat/solosw/02']).toBe(true)
    await set(request, { '/-stat/solosw/02': false })

    // Its own listen began while nobody needed them: once someone does, it asks before it moves on, and may still end it.
    await tool(agent, 'mixing_listen', { strip: 'ch/05' })
    await set(request, { '/-stat/solosw/05': false, '/-stat/solosw/02': true })
    await refuseAll('Ch 2 soloed')
    await set(request, { '/-stat/solosw/02': false })
    await tool(agent, 'mixing_listen', { stop: true })

    // A person's own listen isn't an agent's to move or end.
    const theirs = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/01' },
    })
    expect(theirs.status(), await theirs.text()).toBe(200)
    for (const input of [{ strip: 'ch/05' }, { stop: true }]) {
      expect((await call(agent, 'mixing_listen', input)).status()).toBe(409)
    }
    expect((await read(request, SOLOS))['/-stat/solosw/01']).toBe(true)
    await request.delete('/api/mixing/listen')

    const obs = await startFakeObsSync()
    const savedObs = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data as { host: string; port: number }
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: false },
    })
    try {
      await tool(request, 'obs_connect', {
        host: '127.0.0.1',
        port: obs.port,
        password: '',
      })
      await tool(agent, 'mixing_listen', { strip: 'ch/05' })
      obs.setStreaming(true)
      await expect
        .poll(
          async () =>
            (await tool<{ serviceLive: boolean }>(request, 'solo_buses'))
              .serviceLive,
        )
        .toBe(true)
      // Also while its own listen, begun before the service, is still on: that one it may always end.
      await refuseAll('a service is live')
      await tool(agent, 'mixing_listen', { stop: true })
      await refuseAll('a service is live')
      await tool(agent, 'mixing_listen', { strip: 'ch/05', personAgreed: true })
      await tool(agent, 'mixing_listen', { stop: true })
      expect((await read(request, SOLOS))['/-stat/solosw/05']).toBe(false)
      await set(request, { '/-stat/solosw/02': true })
      await tool(agent, 'osc_undo_change', { ...undos[1]?.[1], confirm: true })
      expect((await read(request, SOLOS))['/-stat/solosw/02']).toBe(false)
    } finally {
      obs.setStreaming(false)
      await request.post('/api/livestream/obs/disconnect')
      await obs.close()
      await request.put('/api/livestream/obs/config', {
        data: { host: savedObs.host, port: savedObs.port },
      })
      await request.put('/api/livestream/obs/scene-automation', {
        data: { enabled: true },
      })
      await agent.dispose()
    }
  })

  test('an agent asks before a solo while someone hears the solo in Monitor audio, and not once they left', async ({
    request,
    baseURL,
  }) => {
    test.setTimeout(120_000)
    const agent = await asAgent(request)
    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const deviceId = consoles.find((c) => c.active)?.id
    const soloLoop = { channels: [31, 32] }
    const card = '/config/routing/CARD/25-32'
    const routed = await read(request, [card])
    await tool(request, 'device_update', { deviceId, soloLoop })
    // The headphones' cable comes back on inputs 31 and 32, which the card sends on.
    await set(request, { [card]: 'AN25-32', '/-stat/solosw/02': false })
    const askFirst = async () =>
      (await tool<{ askFirst: boolean }>(agent, 'solo_buses')).askFirst
    const { cookies } = await request.storageState()
    const cookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
    let phones: WebSocket | undefined
    try {
      expect(await askFirst()).toBe(false)
      phones = new WebSocket(
        `${baseURL?.replace(/^http/, 'ws')}/api/mixing/monitor/stream?mix=solo`,
        { headers: { cookie } } as never,
      )
      const said: string[] = []
      phones.onmessage = ({ data }) => {
        if (typeof data === 'string') said.push(data)
      }
      await expect.poll(() => said.join()).toContain('"type":"start"')

      const before = await read(request, SOLOS)
      for (const [name, input] of ONTO_THE_PHONES) {
        const res = await call(agent, name, input)
        const why = await res.text()
        expect(res.status(), `${name}: ${why}`).toBe(409)
        expect(why, name).toContain('listens to the solo in Monitor audio')
      }
      expect(await askFirst()).toBe(true)
      expect(await read(request, SOLOS)).toEqual(before)
      const agreed = { strip: 'ch/05', personAgreed: true }
      await tool(agent, 'mixing_listen', agreed)
      await tool(agent, 'mixing_listen', { stop: true })

      phones.close()
      await expect.poll(askFirst).toBe(false)
      await tool(agent, 'mixing_listen', { strip: 'ch/05' })
      await tool(agent, 'mixing_listen', { stop: true })
    } finally {
      phones?.close()
      await tool(request, 'device_update', { deviceId, soloLoop: null })
      await set(request, { ...routed, '/-stat/solosw/02': true })
      await agent.dispose()
    }
  })

  test('a person who listens to something else meanwhile keeps it, and the agent is given nothing in its place', async ({
    request,
  }) => {
    await set(request, { '/-stat/solosw/02': false })
    const all = [...CARD, ...SOLOS]
    const before = await read(request, all)
    const listening = call(request, 'audio_listen', {
      sources: [{ solo: 'ch/05' }],
      seconds: LISTEN_SECONDS,
    })
    await expect
      .poll(async () => (await read(request, SOLOS))['/-stat/solosw/05'])
      .toBe(true)
    const theirs = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/02' },
    })
    expect(theirs.status(), await theirs.text()).toBe(200)
    const answer = await listening
    expect(answer.status(), await answer.text()).toBe(409)
    expect(await answer.text()).toContain('Ch 2')
    expect((await read(request, SOLOS))['/-stat/solosw/02']).toBe(true)
    await request.delete('/api/mixing/listen')
    expect(await read(request, all)).toEqual(before)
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
      sources: [{ channel: 3 }],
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
      body: JSON.stringify({ sources: [{ channel: 3 }], seconds: 60 }),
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
        channels: [strip('Low', 3), strip('Lead', 5), strip('Hall', 9)],
        profiles: [],
        rules: { scenes: {}, modes: {} },
        output: { ...config.output, target: 'none' },
      },
      label: 'listening',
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
    const [low, lead, master] = await partsIn(request, heard.captureId)
    expect([low, lead]).toEqual(['hihat', 'bass'])
    expect(master).not.toBe('silence')

    // It plays USB 3, 5 and 9, so no block of sends is free: the channel comes as its socket, and that is said.
    const channel = await listen(request, [{ channel: 3 }])
    expect(channel.setForThis).toBe('Nothing.')
    expect(channel.listeningTo[0]?.what).toContain(
      'as it comes in, before any processing',
    )
    expect(await partsIn(request, channel.captureId)).toEqual(['hihat'])
    expect(await read(request, CARD)).toEqual(before)

    const both = await call(request, 'audio_listen', {
      sources: [{ virtual: 'Low' }, { channel: 3 }],
    })
    expect(both.status()).toBe(400)
    await tool(request, 'broadcast_enable', { enabled: false })
  })
})

test.describe('Mixing agents: listening on an XR18', () => {
  let emulator: Xr18Emulator
  let partsIn: PartsIn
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
          [`/ch/${pad(n)}/mix/lr`, n === MAIN_CHANNEL],
          [`/ch/${pad(n)}/mix/02/level`, n === 5 ? 0 : -90],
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
      [{ channel: 3 }, { output: { port: 'aux', number: 2 } }, { main: true }],
      onCard,
    )
    await expect
      .poll(async () => (await read(request, sends))['/routing/usb/15/src'])
      .toBe(27)
    const during = await read(request, [...sends, ...hall])
    expect(during).toEqual({
      ...before,
      '/routing/usb/16/src': 2,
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
    expect(await partsIn(request, heard.captureId)).toEqual([
      'hihat',
      'bass',
      'snare',
      'snare',
    ])
    expect(await read(request, [...sends, ...hall])).toEqual(before)
  })

  test('the headphones’ cable is found, then a channel is heard through it', async ({
    request,
  }) => {
    test.setTimeout(120_000)
    const all = [...sends, ...hall, '/config/solo/mute', '/-stat/solosw/05']
    const reach = () =>
      tool<{ solo: { reachesThisComputer: boolean; how: string } }>(
        request,
        'solo_buses',
      )
    expect((await reach()).solo).toMatchObject({
      reachesThisComputer: false,
      how: expect.stringContaining('solo_loop_find'),
    })
    // Muted and off the main, as inputs the headphones come back on have to be.
    await set(request, {
      '/ch/15/mix/on': false,
      '/ch/16/mix/on': false,
      '/-stat/solosw/02': false,
    })
    const before = await read(request, all)
    const find = () =>
      tool<{ channels: number[]; problems: string[] }>(
        request,
        'solo_loop_find',
      )
    expect((await find()).channels).toEqual([])
    const cable = createSocket('udp4')
    const ints = Buffer.alloc(8)
    ints.writeInt32BE(15, 0)
    ints.writeInt32BE(16, 4)
    cable.send(
      Buffer.concat([Buffer.from('/-emu/phones\0\0\0\0,ii\0'), ints]),
      emulator.port,
      '127.0.0.1',
      () => cable.close(),
    )
    await expect(async () => {
      expect(await find()).toMatchObject({ channels: [15, 16], problems: [] })
    }).toPass({ timeout: 40_000 })
    expect(await read(request, all)).toEqual(before)

    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const deviceId = consoles.find((c) => c.active)?.id
    await tool(request, 'device_update', {
      deviceId,
      soloLoop: { channels: [15, 16] },
    })
    expect((await reach()).solo.reachesThisComputer).toBe(true)
    const heard = await listen(request, [{ solo: 'ch/05' }], onCard)
    expect(await partsIn(request, heard.captureId)).toEqual(['bass'])
    expect(heard.setForThis).toBe('Nothing.')
    expect(await read(request, all)).toEqual(before)

    // The solo loop's own tool waits for the person's yes as well.
    await set(request, { '/-stat/solosw/02': true })
    const agent = await asAgent(request)
    const take = { strip: 'ch/05', seconds: 1, record: false, ...onCard }
    const asked = await call(agent, 'listen', take)
    expect(asked.status(), await asked.text()).toBe(409)
    expect(await asked.text()).toContain('Ask the person first')
    await tool(agent, 'listen', { ...take, personAgreed: true })
    expect(await read(request, ['/-stat/solosw/02'])).toEqual({
      '/-stat/solosw/02': true,
    })
    await agent.dispose()
    await set(request, { '/-stat/solosw/02': false })
    await tool(request, 'device_update', { deviceId, soloLoop: null })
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
      sources: [{ channel: 3 }],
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
  test('a solo goes off, and the operator’s own is back, when it starts again', async () => {
    test.setTimeout(240_000)
    const first = await server.adminRequest()
    await set(first, { '/-stat/solosw/02': true })
    const all = [...CARD, ...SOLOS]
    const before = await read(first, all)
    const listening = call(first, 'audio_listen', {
      sources: [{ solo: 'ch/05', point: 'post-fader' }],
      seconds: 60,
      personAgreed: true,
    }).catch(() => null)
    await expect
      .poll(async () => (await read(first, SOLOS))['/-stat/solosw/05'])
      .toBe(true)
    await server.crash()
    await listening

    await server.start()
    const again = await server.adminRequest()
    await expect
      .poll(() => read(again, all), { timeout: 30_000 })
      .toEqual(before)
  })

  test('the solo bus plays again when it starts after a crash in the middle of looking for the headphones’ cable', async () => {
    test.setTimeout(240_000)
    const emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    try {
      const first = await server.adminRequest()
      const connected = await first.post('/api/mixing/connect', {
        data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
      })
      expect(connected.status(), await connected.text()).toBe(200)
      const muted = async (on: APIRequestContext) =>
        (await read(on, ['/config/solo/mute']))['/config/solo/mute']
      expect(await muted(first)).toBe(false)
      const finding = call(first, 'solo_loop_find', {}).catch(() => null)
      await expect.poll(() => muted(first), { intervals: [50] }).toBe(true)
      await server.crash()
      await finding

      await server.start()
      const again = await server.adminRequest()
      await expect
        .poll(() => muted(again).catch(() => null), { timeout: 30_000 })
        .toBe(false)
    } finally {
      await emulator.close()
    }
  })
})
