import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  type FakeInput,
  type FakeObsSync,
  startFakeObsSync,
} from './helpers/fake-obs-sync'
import {
  changesAsked,
  connectMixAndObs,
  forgetObsSound,
  heardOnce,
  MIX,
  mixInObs,
} from './helpers/mix-in-obs'
import { runTool, tryTool } from './helpers/mixing-tool'
import { plugSoundCards } from './helpers/sound-cards'

/**
 * One step has OBS play a virtual mixer, whichever one (CH-421): it takes over from the mixer OBS played, the room is
 * heard once, and one undo brings the earlier one back. An empty mixer is refused before anything changes in OBS;
 * one that OBS never reads leaves both mixers as they were; one chosen during a service waits for its end; and OBS's
 * earlier sound is put back. The room is heard once also when the mixer gets into OBS by an Undo or by its Output.
 * Against the practice mixer, a test sound card and a stand-in OBS.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MIXER = 'Mixer (X32 USB)'
const MIC = 'Mic/Aux'
const READY_MADE = 'virtual'

interface ObsSound {
  source: 'church-hub' | 'mixer' | null
  mixer: string | null
  waiting: string | null
  waitingMixer: string | null
  problem: { key: string } | null
  live: boolean
  setSince: number | null
}

interface VirtualMixer {
  kind: string
  id: string
  virtual?: { playing: boolean; enabled: boolean }
}

let obs: FakeObsSync
let disconnect: (request: APIRequestContext) => Promise<void>
const mix = mixInObs(() => obs)
const heardNow = () => obs.heard.at(-1)?.names
const input = (name: string) => obs.inputs.find((i) => i.inputName === name)

const sound = (request: APIRequestContext, mixer?: string) =>
  runTool<ObsSound>(request, 'obs_sound', { mixer })
const use = (request: APIRequestContext, mixer: string) =>
  runTool<ObsSound>(request, 'obs_sound_set', { source: 'church-hub', mixer })

async function virtualMixers(
  request: APIRequestContext,
): Promise<VirtualMixer[]> {
  const res = await request.get('/api/mixing/mixers')
  expect(res.ok(), await res.text()).toBe(true)
  const mixers = (await res.json()).data as VirtualMixer[]
  return mixers.filter(({ kind }) => kind === 'virtual')
}

/** Which mixer plays, and where the sound of each goes. */
async function places(request: APIRequestContext) {
  const mixers = await virtualMixers(request)
  return Promise.all(
    mixers.map(async ({ id, virtual }) => {
      const { config } = await runTool<{
        config: { output: { target: string } }
      }>(request, 'broadcast_get', { mixer: id })
      return { id, ...virtual, target: config.output.target }
    }),
  )
}

async function create(
  request: APIRequestContext,
  name: string,
  inputs: object[] = [{ device: 'test:microphone' }],
): Promise<string> {
  const { id } = await runTool<{ id: string }>(request, 'mixer_create', {
    name,
    inputs,
  })
  return id
}

/** The stream starts, or ends, and Church Hub knows. */
async function goLive(
  request: APIRequestContext,
  streaming: boolean,
): Promise<void> {
  obs.setStreaming(streaming)
  await expect.poll(async () => (await sound(request)).live).toBe(streaming)
}

/** What Church Hub looks at every 20 s, now. */
async function look(request: APIRequestContext): Promise<void> {
  const res = await request.post('/api/mixing/test/obs-sound-look')
  expect(res.status(), await res.text()).toBe(200)
}

test.describe('Mixing: any virtual mixer in OBS, in one step', () => {
  let small = ''
  let empty = ''

  test.beforeAll(async ({ request }) => {
    plugSoundCards([
      {
        id: 'microphone',
        name: 'USB microphone',
        inputs: 1,
        rate: 48_000,
        hz: 440,
        db: -12,
      },
    ])
    obs = await startFakeObsSync()
    disconnect = await connectMixAndObs(request, obs)
    small = await create(request, 'Small hall')
    empty = await create(request, 'Empty', [])
  })

  test.afterAll(async ({ request }) => {
    await mix.stop(request)
    await disconnect(request)
    for (const { id } of await virtualMixers(request)) {
      if (id !== READY_MADE)
        await runTool(request, 'device_remove', { deviceId: id })
    }
    plugSoundCards([])
    await obs.close()
  })

  test('an empty mixer is refused, and OBS keeps its sound', async ({
    request,
  }) => {
    expect((await sound(request, empty)).problem?.key).toBe('obsSound.emptyMix')
    expect((await sound(request, small)).problem).toBeNull()
    const before = await places(request)
    const { status, body } = await tryTool(request, 'obs_sound_set', {
      source: 'church-hub',
      mixer: empty,
    })
    expect(status, body).toBe(409)
    expect(JSON.parse(body).data.text.key).toBe('obsSound.emptyMix')
    expect(await places(request)).toEqual(before)
    expect(changesAsked(obs)).toEqual([])
  })

  test('the mixer chosen is started, sent to OBS and heard there, once', async ({
    request,
  }) => {
    const from = obs.heard.length
    await Promise.all([use(request, small), mix.play(request)])
    expect(heardNow()).toEqual([MIX])
    heardOnce(obs.heard.slice(from))
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      mixer: small,
    })
    expect(await places(request)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: small, playing: true, target: 'obs' }),
        expect.objectContaining({ id: READY_MADE, enabled: false }),
      ]),
    )
  })

  test('another one takes over in OBS, and one undo brings the earlier one back', async ({
    request,
  }) => {
    const from = obs.heard.length
    await Promise.all([use(request, READY_MADE), mix.play(request)])
    expect(heardNow()).toEqual([MIX])
    heardOnce(obs.heard.slice(from))
    expect((await sound(request)).mixer).toBe(READY_MADE)
    // OBS has one source for whichever mixer plays.
    expect(
      obs.inputs.filter((i) => i.inputName.startsWith('Church Hub')),
    ).toHaveLength(1)

    const changes = await request.get('/api/mixing/changes?limit=1')
    const [last] = (await changes.json()).data.changes
    const [undone] = await Promise.all([
      request.post(`/api/mixing/changes/groups/${last.groupId}/undo`),
      mix.play(request),
    ])
    expect(undone.ok(), await undone.text()).toBe(true)
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      mixer: small,
    })
    expect(heardNow()).toEqual([MIX])
  })

  test('one that OBS never reads gives its place back', async ({ request }) => {
    const before = await places(request)
    const { status, body } = await tryTool(request, 'obs_sound_set', {
      source: 'church-hub',
      mixer: READY_MADE,
    })
    expect(status, body).toBe(409)
    expect(JSON.parse(body).data.text.key).toBe('obsSound.notHeard')
    expect(await places(request)).toEqual(before)
    await mix.play(request)
    expect(heardNow()).toEqual([MIX])
    expect((await sound(request)).mixer).toBe(small)
  })

  test('chosen during a service it waits for the end; one removed by then is forgotten', async ({
    request,
  }) => {
    const third = await create(request, 'Youth')
    await goLive(request, true)
    expect(await use(request, third)).toMatchObject({
      waiting: 'church-hub',
      waitingMixer: third,
      mixer: small,
    })
    await runTool(request, 'device_remove', { deviceId: third })
    await goLive(request, false)
    await look(request)
    expect(await sound(request)).toMatchObject({ waiting: null, mixer: small })

    await goLive(request, true)
    await use(request, READY_MADE)
    await look(request)
    expect((await sound(request)).mixer).toBe(small)
    await goLive(request, false)
    const from = obs.heard.length
    await Promise.all([look(request), mix.play(request)])
    heardOnce(obs.heard.slice(from))
    expect(await sound(request)).toMatchObject({
      waiting: null,
      waitingMixer: null,
      mixer: READY_MADE,
    })
  })

  test('during a service the agent gets no mixer into OBS, not even one it made', async ({
    playwright,
    request,
  }) => {
    const { token } = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data
    const agent = await playwright.request.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: {
        Authorization: `Bearer ${token}`,
        'X-Church-Hub-Agent': 'claude-code',
      },
    })
    await runTool(request, 'obs_sound_put_back')
    await goLive(request, true)
    try {
      const made = await create(agent, 'Made by the agent')
      await runTool(agent, 'broadcast_output', { mixer: made, target: 'obs' })
      const on = { mixer: made, enabled: true }
      const refused = await tryTool(agent, 'broadcast_enable', on)
      expect(refused.status, refused.body).toBe(409)
      expect(refused.body).toContain('On air')
      expect(input(MIX)).toBeUndefined()
      expect(heardNow()).toEqual([MIC, MIXER])
      // With no way out it is only heard here: that one it may switch on, and then not send out.
      await runTool(agent, 'broadcast_output', { mixer: made, target: 'none' })
      await runTool(agent, 'broadcast_enable', on)
      const sent = await tryTool(agent, 'broadcast_output', {
        mixer: made,
        target: 'obs',
      })
      expect(sent.status, sent.body).toBe(409)
      // A person may, also during a service.
      await runTool(request, 'broadcast_enable', { ...on, enabled: false })
      await runTool(request, 'device_remove', { deviceId: made })
    } finally {
      await goLive(request, false)
      await agent.dispose()
    }
    await Promise.all([use(request, READY_MADE), mix.play(request)])
  })

  test("OBS's earlier sound is put back", async ({ request }) => {
    await runTool(request, 'obs_sound_put_back')
    expect(input(MIX)).toBeUndefined()
    for (const name of [MIXER, MIC]) {
      expect((input(name) as FakeInput).muted, name).toBe(false)
    }
    expect(await sound(request)).toMatchObject({
      source: 'mixer',
      mixer: null,
      setSince: null,
    })
    // No mixer that was in OBS goes back there by itself, when it is switched on some day.
    for (const { id, target } of await places(request)) {
      expect(target, id).toBe('none')
    }
    await mix.stop(request)
  })

  test('undoing “Put OBS back” has OBS play the mixer again, once, and OBS can be put back again', async ({
    request,
  }) => {
    const changes = await request.get('/api/mixing/changes?limit=1')
    const [last] = (await changes.json()).data.changes
    const from = obs.heard.length
    const [undone] = await Promise.all([
      request.post(`/api/mixing/changes/groups/${last.groupId}/undo`),
      mix.play(request),
    ])
    expect(undone.ok(), await undone.text()).toBe(true)
    await expect.poll(heardNow).toEqual([MIX])
    heardOnce(obs.heard.slice(from))
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      mixer: READY_MADE,
      setSince: expect.any(Number),
    })
    await runTool(request, 'obs_sound_put_back')
    expect(heardNow()).toEqual([MIC, MIXER])
    await mix.stop(request)
  })

  test('taken out of OBS and used there again, it is heard in every scene', async ({
    request,
  }) => {
    const leaves: [string, () => Promise<unknown>][] = [
      ['OBS put back', () => runTool(request, 'obs_sound_put_back')],
      [
        'the mixer switched off',
        () =>
          runTool(request, 'broadcast_enable', {
            mixer: small,
            enabled: false,
          }),
      ],
      [
        'the mixer removed, and back with an undo',
        async () => {
          const { groupId } = await runTool<{ groupId: string }>(
            request,
            'device_remove',
            { deviceId: small },
          )
          // The console's sound, alone: neither silent nor heard twice.
          await expect.poll(heardNow).toEqual([MIXER])
          const undone = await request.post(
            `/api/mixing/changes/groups/${groupId}/undo`,
          )
          expect(undone.ok(), await undone.text()).toBe(true)
        },
      ],
    ]
    await Promise.all([use(request, small), mix.play(request)])
    for (const [how, leave] of leaves) {
      await leave()
      await mix.stop(request)
      await Promise.all([use(request, small), mix.play(request)])
      for (const scene of ['Intro', 'Live']) {
        obs.show(scene)
        expect(heardNow(), `${how}, then ${scene}`).toEqual([MIX])
      }
    }
    await runTool(request, 'obs_sound_put_back')
    expect(heardNow()).toEqual([MIC, MIXER])
    await mix.stop(request)
    await runTool(request, 'broadcast_enable', { mixer: small, enabled: false })
  })

  test('a mixer that played here before OBS got one plays on here once OBS is put back', async ({
    request,
  }) => {
    await runTool(request, 'broadcast_enable', { mixer: small, enabled: true })
    const before = await places(request)
    expect(before).toContainEqual(
      expect.objectContaining({ id: small, enabled: true, target: 'none' }),
    )
    // The same one, then another that takes its place.
    for (const mixer of [small, READY_MADE]) {
      await Promise.all([use(request, mixer), mix.play(request)])
      expect(heardNow()).toEqual([MIX])
      await runTool(request, 'obs_sound_put_back')
      expect(heardNow()).toEqual([MIC, MIXER])
      await expect.poll(() => places(request)).toEqual(before)
      await mix.stop(request)
    }
    await runTool(request, 'broadcast_enable', { mixer: small, enabled: false })
  })

  test('with no virtual mixer left, OBS still gets its sound straight from the console', async ({
    request,
  }) => {
    const removed: string[] = []
    for (const { id } of await virtualMixers(request)) {
      const { groupId } = await runTool<{ groupId: string }>(
        request,
        'device_remove',
        { deviceId: id },
      )
      removed.push(groupId)
    }
    try {
      expect(await virtualMixers(request)).toEqual([])
      expect(await sound(request)).toMatchObject({ obsConnected: true })
      const chosen = await runTool<ObsSound>(request, 'obs_sound_set', {
        source: 'mixer',
      })
      expect(chosen).toMatchObject({ source: 'mixer', mixer: null })
      expect(heardNow()).toEqual([MIXER])
      await runTool(request, 'obs_sound_put_back')
      expect(heardNow()).toEqual([MIC, MIXER])
    } finally {
      for (const groupId of removed.reverse()) {
        const undone = await request.post(
          `/api/mixing/changes/groups/${groupId}/undo`,
        )
        expect(undone.ok(), await undone.text()).toBe(true)
      }
    }
  })

  test('sent to an OBS Church Hub never set, by the mixer’s Output, it is heard once too', async ({
    request,
  }) => {
    await forgetObsSound(request)
    const from = obs.heard.length
    await runTool(request, 'broadcast_output', { mixer: small, target: 'obs' })
    await Promise.all([
      runTool(request, 'broadcast_enable', { mixer: small, enabled: true }),
      mix.play(request),
    ])
    await expect.poll(heardNow).toEqual([MIX])
    heardOnce(obs.heard.slice(from))
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      mixer: small,
      setSince: expect.any(Number),
    })
    await runTool(request, 'obs_sound_put_back')
    expect(heardNow()).toEqual([MIC, MIXER])
    await mix.stop(request)
  })
})
