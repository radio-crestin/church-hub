import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectToFeed } from './helpers/feed-caller'
import { freePort } from './helpers/free-port'
import { hearMix } from './helpers/hear-mix'
import { runTool, tryTool } from './helpers/mixing-tool'
import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'
import { plugSoundCards, type TestSoundCard } from './helpers/sound-cards'

/**
 * Virtual mixers (CH-421): one is there from the start, more are made from
 * this computer's own sound inputs, with a console connected or none, and
 * what goes in is heard where the mix goes out. One plays at a time. Making,
 * renaming and removing one is logged and undone; on air an agent takes none
 * away. The sound cards are test cards, each on a clock of its own.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MICROPHONE: TestSoundCard = {
  id: 'microphone',
  name: 'USB microphone',
  inputs: 1,
  rate: 48_000,
  hz: 440,
  db: -12,
  ppm: 120,
}
const LINE_IN: TestSoundCard = {
  id: 'line',
  name: 'Line in',
  inputs: 2,
  rate: 44_100,
  hz: 300,
  db: -18,
  ppm: -90,
}

interface Mixer {
  kind: 'console' | 'virtual'
  id: string
  name: string
  virtual?: { playing: boolean; enabled: boolean; channels: number }
}

interface Input {
  kind: string
  device: { id: string; name: string } | null
  channels: { source: number; name: string; pan: number }[]
}

interface Created {
  id: string
  name: string
  groupId: string
}

interface Mix {
  config: {
    channels: {
      name: string
      device?: { id: string }
      source: number
      follow: string
      strip: { faderDb: number }
    }[]
    output: { target: string; port: number }
  }
  live: { enabled: boolean }
}

const virtualMixers = async (request: APIRequestContext) => {
  const res = await request.get('/api/mixing/mixers')
  expect(res.ok(), await res.text()).toBe(true)
  const mixers = (await res.json()).data as Mixer[]
  return mixers.filter((mixer) => mixer.kind === 'virtual')
}

const mixerNamed = async (request: APIRequestContext, id: string) =>
  (await virtualMixers(request)).find((mixer) => mixer.id === id)

const mixOf = (request: APIRequestContext, mixer: string) =>
  runTool<Mix>(request, 'broadcast_get', { mixer })

const undoGroup = (
  request: APIRequestContext,
  groupId: string,
  headers: Record<string, string> = {},
) => request.post(`/api/mixing/changes/groups/${groupId}/undo`, { headers })

/** Sends it out on a free port, where only this mix is heard: the one asked for, or the one it got as that was taken. */
async function goesOut(request: APIRequestContext, mixer: string) {
  await runTool(request, 'broadcast_output', {
    mixer,
    target: 'obs',
    port: await freePort(),
  })
  return (await mixOf(request, mixer)).config.output.port
}

test.describe('Mixing: virtual mixers', () => {
  let readyMade: Mix
  let small: Created
  let port = 0

  test.beforeAll(async ({ request }) => {
    plugSoundCards([MICROPHONE, LINE_IN])
    expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
    await runTool(request, 'broadcast_enable', { enabled: false })
    readyMade = await mixOf(request, 'virtual')
  })

  test.afterAll(async ({ request }) => {
    await runTool(request, 'broadcast_enable', { enabled: false })
    for (const { id } of await virtualMixers(request)) {
      if (id !== 'virtual')
        await runTool(request, 'device_remove', { deviceId: id })
    }
    await tryTool(request, 'broadcast_output', { target: 'none' })
    plugSoundCards([])
    await request.post('/api/mixing/disconnect')
  })

  test('one is there from the start, off, with no console', async ({
    request,
  }) => {
    expect(await virtualMixers(request)).toEqual([
      expect.objectContaining({
        id: 'virtual',
        virtual: expect.objectContaining({ playing: true, enabled: false }),
      }),
    ])
  })

  test("this computer's sound inputs are listed as the channels they would make", async ({
    request,
  }) => {
    const { inputs } = await runTool<{ inputs: Input[] }>(
      request,
      'mixer_inputs',
      { refresh: true },
    )
    // The computer may have cards of its own (GitHub's Macs do), listed beside these.
    const ours = inputs.filter(({ device }) => device?.id.startsWith('test:'))
    expect(ours).toMatchObject([
      {
        kind: 'microphone',
        device: { id: 'test:microphone', name: 'USB microphone' },
        channels: [{ source: 1, name: 'USB microphone', pan: 0 }],
      },
      {
        kind: 'line',
        device: { id: 'test:line', name: 'Line in' },
        channels: [
          { source: 1, name: 'Line in L', pan: -1 },
          { source: 2, name: 'Line in R', pan: 1 },
        ],
      },
    ])
  })

  test('a card plugged in since the last look goes into a new mixer, and into one that is there', async ({
    request,
  }) => {
    const plugged = [MICROPHONE, LINE_IN]
    const plugIn = (id: string) => {
      plugged.push({ ...MICROPHONE, id, name: id })
      plugSoundCards(plugged)
      return [{ device: `test:${id}` }]
    }
    const { id } = await runTool<Created>(request, 'mixer_create', {
      name: 'Late',
      inputs: plugIn('Headset'),
    })
    await runTool(request, 'broadcast_channel_add', {
      mixer: id,
      inputs: plugIn('Second headset'),
    })
    const { config } = await mixOf(request, id)
    expect(config.channels.map(({ name }) => name)).toEqual([
      'Headset',
      'Second headset',
    ])
    await runTool(request, 'device_remove', { deviceId: id })
    plugSoundCards([MICROPHONE, LINE_IN])
  })

  test('two microphones of the same model are two inputs, each heard as itself', async ({
    request,
  }) => {
    const twin = { ...MICROPHONE, name: 'USB PnP Audio Device' }
    plugSoundCards([
      { ...twin, id: 'left', hz: 500 },
      { ...twin, id: 'right', hz: 700 },
    ])
    let mixer = ''
    try {
      const { inputs } = await runTool<{ inputs: Input[] }>(
        request,
        'mixer_inputs',
        { refresh: true },
      )
      const devices = inputs.map(({ device }) => device?.id)
      expect(devices).toEqual(
        expect.arrayContaining(['test:left', 'test:right']),
      )
      ;({ id: mixer } = await runTool<Created>(request, 'mixer_create', {
        name: 'Twins',
        inputs: [{ device: 'test:left' }, { device: 'test:right' }],
      }))
      const at = await goesOut(request, mixer)
      await runTool(request, 'broadcast_enable', { mixer, enabled: true })
      const level = async (hz: number) =>
        (await hearMix(at, [hz]))[hz]?.left ?? 0
      await expect.poll(() => level(700)).toBeGreaterThan(-25)
      await expect.poll(() => level(500)).toBeGreaterThan(-25)

      // One unplugged is silent, and the other isn't heard in its place, whatever is changed on the mixer meanwhile.
      plugSoundCards([
        { ...twin, id: 'left', hz: 500 },
        { ...twin, id: 'right', hz: 700, unplugged: true },
        LINE_IN,
      ])
      await expect.poll(() => level(700)).toBeLessThan(-60)
      await runTool(request, 'broadcast_channel_add', {
        mixer,
        inputs: [{ device: 'test:line' }],
      })
      await expect.poll(() => level(300)).toBeGreaterThan(-30)
      // One microphone is at -15 dB, twice the same at -9. The loudest of three: a busy computer drops pieces of the
      // mix, which only makes a tone weaker.
      const heard = [await level(500), await level(500), await level(500)]
      expect(Math.max(...heard)).toBeGreaterThan(-45)
      expect(Math.max(...heard)).toBeLessThan(-14)
      const { cards } = await runTool<{
        cards: { deviceId: string; state: string }[]
      }>(request, 'broadcast_status', { mixer })
      expect(cards).toContainEqual(
        expect.objectContaining({ deviceId: 'test:right', state: 'lost' }),
      )
    } finally {
      if (mixer) await runTool(request, 'device_remove', { deviceId: mixer })
      plugSoundCards([MICROPHONE, LINE_IN])
      await runTool(request, 'mixer_inputs', { refresh: true })
    }
  })

  test('an unplugged microphone stays silent: one of the same model that nobody chose never plays for it', async ({
    request,
  }) => {
    const model = { ...MICROPHONE, name: 'USB PnP Audio Device' }
    const pulpit = { ...model, id: 'pulpit', hz: 500 }
    const office = { ...model, id: 'office', hz: 700 }
    const gone = { ...pulpit, unplugged: true }
    let mixer = ''
    const level = async (at: number, hz: number) =>
      (await hearMix(at, [hz]))[hz]?.left ?? 0
    const status = () =>
      runTool<{
        running: boolean
        cards?: { deviceId: string; state: string }[]
      }>(request, 'broadcast_status', { mixer })
    try {
      // Beside another card, and as the mixer's only one: the mix goes on, or stops and waits for it.
      for (const beside of [[LINE_IN], []]) {
        plugSoundCards([pulpit, office, ...beside])
        await runTool(request, 'mixer_inputs', { refresh: true })
        ;({ id: mixer } = await runTool<Created>(request, 'mixer_create', {
          name: 'Pulpit only',
          inputs: [
            { device: 'test:pulpit' },
            ...beside.map(({ id }) => ({ device: `test:${id}` })),
          ],
        }))
        const at = await goesOut(request, mixer)
        await runTool(request, 'broadcast_enable', { mixer, enabled: true })
        await expect.poll(() => level(at, 500)).toBeGreaterThan(-25)

        plugSoundCards([gone, office, ...beside])
        if (beside.length > 0) {
          await expect
            .poll(async () => (await status()).cards, { timeout: 30_000 })
            .toContainEqual(
              expect.objectContaining({
                deviceId: 'test:pulpit',
                state: 'lost',
              }),
            )
          // Longer than the 3 s between two looks for it: it is looked for again meanwhile.
          const heard = await hearMix(at, [300, 700], 5)
          // Heard at all: a busy computer drops pieces of the mix, which makes a tone weaker.
          expect(heard[300]?.left).toBeGreaterThan(-45)
          expect(heard[700]?.left).toBeLessThan(-60)
        } else {
          const running = async () => (await status()).running
          await expect.poll(running, { timeout: 30_000 }).toBe(false)
          // It tries to start again after 1 s, then 2 s: by then it would play the other one.
          await new Promise((resolve) => setTimeout(resolve, 5_000))
          expect(await running()).toBe(false)
        }

        plugSoundCards([pulpit, office, ...beside])
        await expect
          .poll(() => level(at, 500).catch(() => -Infinity), {
            timeout: 45_000,
          })
          .toBeGreaterThan(-25)
        expect(await level(at, 700)).toBeLessThan(-60)
        await runTool(request, 'device_remove', { deviceId: mixer })
        mixer = ''
      }
    } finally {
      if (mixer) await runTool(request, 'device_remove', { deviceId: mixer })
      plugSoundCards([MICROPHONE, LINE_IN])
      await runTool(request, 'mixer_inputs', { refresh: true })
    }
  })

  test('whoever was connected before a microphone was unplugged gets the sound once the mix plays again', async ({
    request,
  }) => {
    const pulpit = { ...MICROPHONE, id: 'pulpit', name: 'Pulpit', hz: 500 }
    let mixer = ''
    const callers: Awaited<ReturnType<typeof connectToFeed>>[] = []
    try {
      plugSoundCards([pulpit, LINE_IN])
      ;({ id: mixer } = await runTool<Created>(request, 'mixer_create', {
        name: 'Unplugged on air',
        inputs: [{ device: 'test:pulpit' }, { device: 'test:line' }],
      }))
      const at = await goesOut(request, mixer)
      await runTool(request, 'broadcast_enable', { mixer, enabled: true })
      const level = async (hz: number) =>
        (await hearMix(at, [hz]))[hz]?.left ?? 0
      await expect.poll(() => level(500)).toBeGreaterThan(-25)

      const call = async (options?: { halfway: boolean }) => {
        const caller = await connectToFeed(at, options)
        callers.push(caller)
        return caller
      }
      const before = [await call(), await call({ halfway: true })]
      plugSoundCards([{ ...pulpit, unplugged: true }, LINE_IN])
      await expect
        .poll(() => runTool(request, 'broadcast_status', { mixer }), {
          timeout: 30_000,
        })
        .toMatchObject({
          running: true,
          cards: expect.arrayContaining([
            expect.objectContaining({ deviceId: 'test:pulpit', state: 'lost' }),
          ]),
        })

      for (const caller of before) {
        // Let go before it began to ask, or told to ask again (503), it calls again, as any HTTP client does.
        const answer = await caller.ask()
        expect(answer).not.toBe('no answer')
        if (answer !== 200) {
          await expect.poll(async () => (await call()).ask()).toBe(200)
        }
      }
      expect(await level(300)).toBeGreaterThan(-45)
    } finally {
      for (const caller of callers) caller.close()
      if (mixer) await runTool(request, 'device_remove', { deviceId: mixer })
      plugSoundCards([MICROPHONE, LINE_IN])
      await runTool(request, 'mixer_inputs', { refresh: true })
    }
  })

  test('changes of one mixer made at once are all kept', async ({
    request,
  }) => {
    const channels = async (mixer: string) =>
      (await mixOf(request, mixer)).config.channels
    const names = async (mixer: string) =>
      (await channels(mixer)).map(({ name }) => name).sort()
    const { id: mixer } = await runTool<Created>(request, 'mixer_create', {
      name: 'All at once',
      inputs: [{ device: 'test:microphone', name: 'Pastor' }],
    })
    try {
      const add = (name: string, input: number) =>
        runTool(request, 'broadcast_channel_add', {
          mixer,
          inputs: [{ device: 'test:line', input, name }],
        })
      await Promise.all([
        add('Piano', 1),
        add('Guitar', 2),
        runTool(request, 'broadcast_channel_set', {
          mixer,
          channel: 'Pastor',
          faderDb: -20,
        }),
        add('Violin', 1),
      ])
      expect(await names(mixer)).toEqual([
        'Guitar',
        'Pastor',
        'Piano',
        'Violin',
      ])
      const pastor = (await channels(mixer)).find((c) => c.name === 'Pastor')
      expect(pastor?.strip.faderDb).toBe(-20)
      await Promise.all(
        ['Piano', 'Guitar', 'Violin'].map((channel) =>
          runTool(request, 'broadcast_channel_rename', {
            mixer,
            channel,
            name: `${channel} 2`,
          }),
        ),
      )
      expect(await names(mixer)).toEqual([
        'Guitar 2',
        'Pastor',
        'Piano 2',
        'Violin 2',
      ])
      await Promise.all(
        ['Piano 2', 'Violin 2'].map((channel) =>
          runTool(request, 'broadcast_channel_remove', { mixer, channel }),
        ),
      )
      expect(await names(mixer)).toEqual(['Guitar 2', 'Pastor'])
    } finally {
      await runTool(request, 'device_remove', { deviceId: mixer })
    }
  })

  test('one made with no console mixes two sound cards, and they are heard where it goes out', async ({
    request,
  }) => {
    small = await runTool<Created>(request, 'mixer_create', {
      name: 'Small hall',
      inputs: [{ device: 'USB microphone' }, { device: 'test:line' }],
    })
    // Making it changes nothing that plays: it is off, and goes nowhere.
    expect(await virtualMixers(request)).toMatchObject([
      { id: 'virtual', virtual: { playing: true, enabled: false } },
      {
        id: small.id,
        name: 'Small hall',
        virtual: { playing: false, enabled: false, channels: 3 },
      },
    ])
    expect((await mixOf(request, small.id)).config.output.target).toBe('none')

    port = await goesOut(request, small.id)
    await runTool(request, 'broadcast_enable', {
      mixer: small.id,
      enabled: true,
    })
    // The microphone in the middle, the line's two sides each on its own.
    await expect(async () => {
      const heard = await hearMix(port, [440, 300, 600, 1000])
      expect(heard[440]?.left).toBeGreaterThan(-20)
      expect(
        Math.abs((heard[440]?.left ?? 0) - (heard[440]?.right ?? 99)),
      ).toBeLessThan(0.5)
      expect(heard[300]?.left).toBeGreaterThan(-24)
      expect(heard[300]?.right).toBeLessThan(-60)
      expect(heard[600]?.right).toBeGreaterThan(-24)
      expect(heard[600]?.left).toBeLessThan(-60)
      expect(heard[1000]?.left).toBeLessThan(-60)
    }).toPass({ timeout: 30_000 })
  })

  test('a profile chosen by hand puts on air the inputs it was saved with, and one Undo puts all back', async ({
    request,
  }) => {
    const mixer = small.id
    const follows = async () =>
      (await mixOf(request, mixer)).config.channels.map(({ follow }) => follow)
    const channels = (await mixOf(request, mixer)).config.channels.map(
      ({ name }) => ({ name, on: true }),
    )
    const save = (name: string, list: { name: string; on: boolean }[]) =>
      runTool(request, 'broadcast_profile_save', {
        mixer,
        profile: { name, channels: list, inserts: [] },
      })
    await save('Worship', channels)
    const [first, ...rest] = channels
    if (!first) throw new Error('the mixer has no input')
    // Switched off by hand, then saved so, as a person does.
    await runTool(request, 'broadcast_channel_set', {
      mixer,
      channel: first.name,
      follow: 'alwaysOff',
    })
    await save('Talk', [{ ...first, on: false }, ...rest])

    const { groupId } = await runTool<{ groupId: string }>(
      request,
      'broadcast_profile_set',
      { mixer, profile: 'Worship' },
    )
    expect(await follows()).toEqual(channels.map(() => 'alwaysOn'))
    await expect
      .poll(async () => (await hearMix(port, [440]))[440]?.left)
      .toBeGreaterThan(-20)

    expect((await undoGroup(request, groupId)).ok()).toBe(true)
    expect(await follows()).toEqual([
      'alwaysOff',
      ...rest.map(() => 'alwaysOn'),
    ])
    // One it has off is left as it is.
    await runTool(request, 'broadcast_profile_set', { mixer, profile: 'Talk' })
    expect((await follows())[0]).toBe('alwaysOff')

    await runTool(request, 'broadcast_profile_set', { mixer, profile: null })
    for (const { name } of [{ name: 'Worship' }, { name: 'Talk' }]) {
      await runTool(request, 'broadcast_profile_save', {
        mixer,
        profile: { name, channels: [], inserts: [] },
        remove: true,
      })
    }
    await runTool(request, 'broadcast_channel_set', {
      mixer,
      channel: first.name,
      follow: 'alwaysOn',
    })
  })

  test('while it plays an input is taken off, and another added and renamed', async ({
    request,
  }) => {
    await runTool(request, 'broadcast_channel_remove', {
      mixer: small.id,
      channel: 'Line in L',
    })
    await expect(async () => {
      expect((await hearMix(port, [300]))[300]?.left).toBeLessThan(-60)
    }).toPass({ timeout: 30_000 })

    const { added } = await runTool<{ added: string[] }>(
      request,
      'broadcast_channel_add',
      {
        mixer: small.id,
        inputs: [{ device: 'test:line', input: 1, name: 'Guitar' }],
      },
    )
    expect(added).toEqual(['Guitar'])
    await expect(async () => {
      expect((await hearMix(port, [300]))[300]?.left).toBeGreaterThan(-30)
    }).toPass({ timeout: 30_000 })

    await runTool(request, 'broadcast_channel_rename', {
      mixer: small.id,
      channel: 'Guitar',
      name: 'Bass',
    })
    const { config } = await mixOf(request, small.id)
    expect(config.channels.map((channel) => channel.name)).toEqual([
      'USB microphone',
      'Line in R',
      'Bass',
    ])
    // The ready-made one is as it was.
    expect((await mixOf(request, 'virtual')).config).toEqual(readyMade.config)
  })

  test('on air, an agent takes no mixer away: not by removing it, nor by undoing that it was made', async ({
    baseURL,
    request,
  }) => {
    const { token } = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data as { token: string }
    const agent = (path: string, body: object = {}) =>
      rawRequest(baseURL as string, path, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })
    const removed = await agent('/api/mixing/tools/device_remove', {
      deviceId: small.id,
    })
    expect(removed.status, removed.body).toBe(409)
    expect(removed.body).toContain('On air')
    const undo = `/api/mixing/changes/groups/${small.groupId}/undo`
    for (const body of [{}, { force: true }]) {
      const undone = await agent(undo, body)
      expect(undone.status, undone.body).toBe(409)
    }
    expect(await mixerNamed(request, small.id)).toMatchObject({
      virtual: { playing: true, enabled: true },
    })

    // It makes another one beside it, and takes that one away: it isn't heard.
    const made = await agent('/api/mixing/tools/mixer_create', {
      name: "The agent's",
      inputs: [{ device: 'test:microphone' }],
    })
    expect(made.status, made.body).toBe(200)
    const its = JSON.parse(made.body).data as Created
    expect(await mixerNamed(request, its.id)).toBeDefined()
    const gone = await agent(`/api/mixing/changes/groups/${its.groupId}/undo`)
    expect(gone.status, gone.body).toBe(200)
    expect(await mixerNamed(request, its.id)).toBeUndefined()
  })

  test('one plays at a time: another switched on takes its place and where it goes, and one undo puts it back', async ({
    request,
  }) => {
    const { id } = await runTool<Created>(request, 'mixer_create', {
      name: 'Microphone only',
      inputs: [{ device: 'test:microphone' }],
    })
    const { groupId } = await runTool<{ groupId: string }>(
      request,
      'broadcast_enable',
      { mixer: id, enabled: true },
    )
    expect(await mixerNamed(request, id)).toMatchObject({
      virtual: { playing: true, enabled: true },
    })
    expect(await mixerNamed(request, small.id)).toMatchObject({
      virtual: { playing: false, enabled: false },
    })
    await expect(async () => {
      const heard = await hearMix(port, [440, 600])
      expect(heard[440]?.left).toBeGreaterThan(-20)
      expect(heard[600]?.right).toBeLessThan(-60)
    }).toPass({ timeout: 30_000 })

    const undone = await undoGroup(request, groupId)
    expect(undone.status(), await undone.text()).toBe(200)
    expect(await mixerNamed(request, small.id)).toMatchObject({
      virtual: { playing: true, enabled: true },
    })
    await expect(async () => {
      expect((await hearMix(port, [600]))[600]?.right).toBeGreaterThan(-24)
    }).toPass({ timeout: 30_000 })
  })

  test('renamed and removed, and an undo brings it back whole', async ({
    request,
  }) => {
    await runTool(request, 'device_update', {
      deviceId: small.id,
      name: 'Youth hall',
    })
    expect(await mixerNamed(request, small.id)).toMatchObject({
      name: 'Youth hall',
    })
    const before = await mixOf(request, small.id)
    const { groupId } = await runTool<{ groupId: string }>(
      request,
      'device_remove',
      { deviceId: small.id },
    )
    expect(await mixerNamed(request, small.id)).toBeUndefined()
    const missing = await tryTool(request, 'broadcast_get', {
      mixer: small.id,
    })
    expect(missing.status).toBeGreaterThanOrEqual(400)

    const undone = await undoGroup(request, groupId)
    expect(undone.status(), await undone.text()).toBe(200)
    expect(await mixerNamed(request, small.id)).toMatchObject({
      name: 'Youth hall',
    })
    expect((await mixOf(request, small.id)).config).toEqual(before.config)
  })

  test('beside a connected console, a mixer takes its inputs over USB and a microphone of the computer', async ({
    request,
  }) => {
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    const { inputs } = await runTool<{ inputs: Input[] }>(
      request,
      'mixer_inputs',
      { refresh: true },
    )
    expect(inputs[0]).toMatchObject({ kind: 'console', device: null })
    const both = await runTool<Created>(request, 'mixer_create', {
      inputs: [{ device: 'console', input: 1 }, { device: 'test:microphone' }],
    })
    expect(both.name).toBe('Virtual mixer 2')
    const { config } = await mixOf(request, both.id)
    expect(config.channels[0]?.device).toBeUndefined()
    expect(config.channels[1]?.device?.id).toBe('test:microphone')

    // It takes over from the one that plays, and is heard where that one was.
    await runTool(request, 'broadcast_enable', {
      mixer: both.id,
      enabled: true,
    })
    expect((await mixOf(request, both.id)).config.output).toMatchObject({
      target: 'obs',
      port,
    })
    await expect(async () => {
      expect((await hearMix(port, [440]))[440]?.left).toBeGreaterThan(-20)
    }).toPass({ timeout: 30_000 })
  })

  test('only who may set up the mixer makes one, and only who may mix hears the inputs', async ({
    baseURL,
    request,
  }) => {
    const as = async (permissions: string[]) => {
      const id = await createUser(request, permissions)
      const token = await loginToken(baseURL as string, id)
      const post = (path: string, body: object = {}) =>
        rawRequest(baseURL as string, path, {
          method: 'POST',
          headers: {
            Cookie: `user_auth=${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })
      return { id, post }
    }
    const viewer = await as(['mixing.view'])
    const operator = await as(['mixing.view', 'mixing.control'])
    try {
      for (const who of [viewer, operator]) {
        const listed = await who.post('/api/mixing/tools/mixer_inputs')
        expect(listed.status, listed.body).toBe(200)
        for (const [tool, input] of [
          ['mixer_create', { name: 'Not mine to make' }],
          ['device_update', { deviceId: 'virtual', name: 'x' }],
          ['device_remove', { deviceId: 'virtual' }],
        ] as const) {
          const refused = await who.post(`/api/mixing/tools/${tool}`, input)
          expect(refused.status, `${tool}: ${refused.body}`).toBe(403)
        }
      }

      const hears = async (who: typeof viewer, withinMs: number) => {
        const answer = await who.post('/api/mixing/meters/ticket')
        expect(answer.status, answer.body).toBe(200)
        const { ticket } = JSON.parse(answer.body).data as { ticket: string }
        return inputLevels(baseURL as string, ticket, withinMs)
      }
      expect(await hears(operator, 15_000)).toBeGreaterThan(-20)
      // The inputs sound by now: two seconds without a level is a no.
      expect(await hears(viewer, 2_000)).toBeNull()
    } finally {
      for (const { id } of [viewer, operator]) {
        await request.delete(`/api/users/${id}`)
      }
    }
  })
})

/** The microphone's level as a page watching this computer's inputs gets it; null when it gets none in that time. */
async function inputLevels(
  baseURL: string,
  ticket: string,
  withinMs: number,
): Promise<number | null> {
  const socket = new WebSocket(`${baseURL.replace(/^http/, 'ws')}/ws`)
  try {
    return await new Promise<number | null>((resolve, reject) => {
      socket.onerror = () => reject(new Error('The socket did not open'))
      socket.onopen = () => {
        socket.send(
          JSON.stringify({
            type: 'mixing_meters',
            payload: { sets: ['levels', 'inputs'], ticket },
          }),
        )
        setTimeout(() => resolve(null), withinMs)
      }
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as {
          type: string
          payload: { levels?: Record<string, number> }
        }
        const level = message.payload?.levels?.['input:test:microphone']
        if (message.type === 'mixing_meters' && level !== undefined) {
          if (level > -80) resolve(level)
        }
      }
    })
  } finally {
    socket.close()
  }
}
