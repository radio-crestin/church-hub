import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  type FakeInput,
  type FakeObsSync,
  startFakeObsSync,
} from './helpers/fake-obs-sync'
import {
  connectMixAndObs,
  forgetObsSound,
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
/** Both sounds, or none, for as long as OBS takes to be told. */
const CHANGING_MS = 1_000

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

/** Since `from`, the room was heard twice, or not at all, only while OBS was being told. */
function heardOnce(from: number): void {
  const since = obs.heard.slice(from)
  for (const [i, { at, names }] of since.entries()) {
    if (names.length === 1) continue
    const until = since[i + 1]?.at ?? Date.now()
    expect(until - at, `heard: ${names.join(' + ')}`).toBeLessThan(CHANGING_MS)
  }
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
    expect(
      obs.requests.filter(({ requestType }) => !/^Get/.test(requestType)),
    ).toEqual([])
  })

  test('the mixer chosen is started, sent to OBS and heard there, once', async ({
    request,
  }) => {
    const from = obs.heard.length
    await Promise.all([use(request, small), mix.play(request)])
    expect(heardNow()).toEqual([MIX])
    heardOnce(from)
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
    heardOnce(from)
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
    heardOnce(from)
    expect(await sound(request)).toMatchObject({
      waiting: null,
      waitingMixer: null,
      mixer: READY_MADE,
    })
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
    heardOnce(from)
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      mixer: READY_MADE,
      setSince: expect.any(Number),
    })
    await runTool(request, 'obs_sound_put_back')
    expect(heardNow()).toEqual([MIC, MIXER])
    await mix.stop(request)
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
    heardOnce(from)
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
