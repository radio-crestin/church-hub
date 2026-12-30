import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  type FakeInput,
  type FakeObsSync,
  startFakeObsSync,
} from './helpers/fake-obs-sync'
import {
  changesAsked,
  connectMixAndObs,
  connectObs,
  forgetObsSound,
  heardOnce,
  MIX,
  mixInObs,
  mixingTool,
  savedInObs,
} from './helpers/mix-in-obs'

/**
 * Where OBS gets its sound (CH-382): Church Hub's mix, or straight from the mixer. An OBS already in use keeps its
 * sound until someone chooses, a new one gets Church Hub's by itself; the room is heard once, whichever is chosen
 * and while it changes; nothing changes during a service; and OBS can be put back as it was. Against the practice
 * mixer's card, the real feed and a stand-in OBS that says what its stream heard.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MIXER = 'Mixer (X32 USB)'
const MIC = 'Mic/Aux'
const OURS = 'Church Hub · Mixer'

type Source = 'church-hub' | 'mixer'

interface ObsSound {
  source: Source | null
  waiting: Source | null
  problem: { key: string } | null
  live: boolean
  own: { name: string }[] | null
  setSince: number | null
}

let obs: FakeObsSync
let others: FakeObsSync[] = []
let disconnect: (request: APIRequestContext) => Promise<void>
const mix = mixInObs(() => obs)

const sound = (request: APIRequestContext) =>
  mixingTool<ObsSound>(request, 'obs_sound')
const choose = (request: APIRequestContext, source: Source) =>
  mixingTool<ObsSound>(request, 'obs_sound_set', { source })
const input = (name: string) => obs.inputs.find((i) => i.inputName === name)
const heardNow = () => obs.heard.at(-1)?.names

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

async function useChurchHub(request: APIRequestContext): Promise<void> {
  await Promise.all([choose(request, 'church-hub'), mix.play(request)])
  expect(heardNow()).toEqual([MIX])
}

test.describe('Mixing: where OBS gets its sound', () => {
  test.beforeAll(async ({ request }) => {
    obs = await startFakeObsSync()
    const mixer = input(MIXER)
    if (!mixer) throw new Error('the stand-in has no mixer input')
    // Lined up by hand in OBS, long ago.
    mixer.syncOffsetMs = 400
    disconnect = await connectMixAndObs(request, obs)
  })

  test.afterAll(async ({ request }) => {
    await mix.stop(request)
    await disconnect(request)
    await Promise.all([obs, ...others].map((each) => each.close()))
  })

  test('an OBS already in use keeps its sound until someone chooses', async ({
    request,
  }) => {
    await look(request)
    const { source, own, setSince } = await sound(request)
    expect(source).toBe('mixer')
    expect(own?.map(({ name }) => name)).toEqual([MIXER, MIC])
    expect(setSince).toBeNull()
    expect(changesAsked(obs)).toEqual([])
  })

  test('Church Hub: its mix is heard, and only it', async ({ request }) => {
    const from = obs.heard.length
    await useChurchHub(request)
    heardOnce(obs.heard.slice(from))
    expect(input(MIC)?.muted).toBe(true)
    // What the computer itself plays isn't the room's sound.
    expect(input('Desktop Audio')?.muted).toBe(false)
    expect((await sound(request)).source).toBe('church-hub')
    await look(request)
    expect(input(MIX)?.syncOffsetMs).not.toBe(0)
    await savedInObs(obs)
  })

  test('straight from the mixer: its input is heard again, and the mix leaves OBS', async ({
    request,
  }) => {
    const from = obs.heard.length
    await choose(request, 'mixer')
    expect(heardNow()).toEqual([MIXER])
    heardOnce(obs.heard.slice(from))
    await expect.poll(() => input(MIX)).toBeUndefined()
    expect(input(MIC)?.muted).toBe(true)
    await mix.stop(request)
  })

  test('during a service nothing changes: the choice waits until it ends', async ({
    request,
  }) => {
    await goLive(request, true)
    expect((await choose(request, 'church-hub')).waiting).toBe('church-hub')
    await look(request)
    expect(heardNow()).toEqual([MIXER])
    expect(input(MIX)).toBeUndefined()

    // Choosing what is heard now forgets it.
    expect((await choose(request, 'mixer')).waiting).toBeNull()
    await choose(request, 'church-hub')
    await goLive(request, false)
    const from = obs.heard.length
    await Promise.all([look(request), mix.play(request)])
    expect(heardNow()).toEqual([MIX])
    heardOnce(obs.heard.slice(from))
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      waiting: null,
    })
  })

  test('the mix taken off OBS elsewhere: the mixer is heard again', async ({
    request,
  }) => {
    await mix.stop(request)
    await mixingTool(request, 'broadcast_output', { target: 'none' })
    await expect.poll(heardNow).toEqual([MIXER])
    expect((await sound(request)).source).toBe('mixer')
  })

  test('OBS is put back as it was', async ({ request }) => {
    await useChurchHub(request)
    await mixingTool(request, 'obs_sound_put_back')
    expect(input(MIX)).toBeUndefined()
    expect(input(MIXER)).toMatchObject({ muted: false, syncOffsetMs: 400 })
    expect(input(MIC)?.muted).toBe(false)
    expect(await sound(request)).toMatchObject({
      source: 'mixer',
      setSince: null,
    })
    await savedInObs(obs)
    await mix.stop(request)
  })

  test('the mixer chosen during a service: the mix leaves OBS once it ends', async ({
    request,
  }) => {
    await useChurchHub(request)
    await goLive(request, true)
    expect((await choose(request, 'mixer')).waiting).toBe('mixer')
    await goLive(request, false)
    const from = obs.heard.length
    await look(request)
    expect(heardNow()).toEqual([MIXER])
    heardOnce(obs.heard.slice(from))
    await expect.poll(() => input(MIX)).toBeUndefined()
    expect(await sound(request)).toMatchObject({
      source: 'mixer',
      waiting: null,
      problem: null,
    })
    await mix.stop(request)
    await mixingTool(request, 'obs_sound_put_back')
  })

  test('the mixer switched off after the service: the choice waits for it', async ({
    request,
  }) => {
    const mixerOff = async () =>
      expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
    const mixerOn = async () =>
      expect(
        (
          await request.post('/api/mixing/connect', {
            data: { kind: 'practice' },
          })
        ).ok(),
      ).toBe(true)
    const mixer = input(MIXER) as FakeInput

    await goLive(request, true)
    await choose(request, 'church-hub')
    await mixerOff()
    await goLive(request, false)
    await look(request)
    expect((await sound(request)).waiting).toBe('church-hub')
    expect(heardNow()).toEqual([MIC, MIXER])
    await mixerOn()
    await Promise.all([look(request), mix.play(request)])
    expect(heardNow()).toEqual([MIX])

    await goLive(request, true)
    await choose(request, 'mixer')
    await mixerOff()
    mixer.unplugged = true
    await goLive(request, false)
    await look(request)
    expect((await sound(request)).waiting).toBe('mixer')
    expect(heardNow()).toEqual([MIX])
    // Its network is there before its sound card: tried again at the next look.
    await mixerOn()
    await look(request)
    expect(await sound(request)).toMatchObject({
      waiting: 'mixer',
      problem: { key: 'obsSound.mixerSilent' },
    })
    expect(heardNow()).toEqual([MIX])
    mixer.unplugged = false
    await look(request)
    expect(heardNow()).toEqual([MIXER])
    expect((await sound(request)).waiting).toBeNull()
    await mix.stop(request)
    await mixingTool(request, 'obs_sound_put_back')
  })

  test('a camera test measures the sound it began with', async ({
    request,
  }) => {
    await goLive(request, true)
    await choose(request, 'church-hub')
    await goLive(request, false)
    await mixingTool(request, 'obs_sync_start')
    await look(request)
    expect((await sound(request)).waiting).toBe('church-hub')
    expect(input(MIX)).toBeUndefined()
    const refused = await mixingTool<{ text: { key: string } }>(
      request,
      'obs_sound_set',
      { source: 'church-hub' },
      409,
    )
    expect(refused.text.key).toBe('obsSound.measuring')
    await mixingTool(request, 'obs_sync_cancel')
    await Promise.all([look(request), mix.play(request)])
    expect(heardNow()).toEqual([MIX])
    await mixingTool(request, 'obs_sound_put_back')
    await mix.stop(request)
  })

  test('put back: what was added to OBS since is as it was, too', async ({
    request,
  }) => {
    await useChurchHub(request)
    const live = obs.scenes.get('Live') ?? []
    const add = (like: string, inputName: string) => {
      const added = { ...(input(like) as FakeInput), inputName, muted: false }
      obs.inputs.push(added)
      live.push({
        sceneItemId: 900 + live.length,
        sourceName: inputName,
        enabled: true,
      })
      return added
    }
    const lapel = add(MIC, 'Lapel')
    const balcony = add('Close-up', 'Balcony')
    const late = {
      filterName: 'By hand',
      filterKind: 'gpu_delay',
      filterSettings: { delay_ms: 80 },
      filterEnabled: true,
    }
    await choose(request, 'mixer')
    expect(heardNow()).toEqual([MIXER])
    expect(lapel.muted).toBe(true)
    await mix.stop(request)
    // A delay of Church Hub's own on the new camera, from a profile.
    balcony.filters = [late]
    await mixingTool(request, 'obs_sync_profile_save', { name: 'Balcony' })
    balcony.filters = []
    await mixingTool(request, 'obs_sync_profile_apply', { name: 'Balcony' })
    expect(balcony.filters).toHaveLength(1)

    await mixingTool(request, 'obs_sound_put_back')
    expect(balcony.filters).toEqual([])
    expect(heardNow()).toEqual(['Lapel', MIC, MIXER])
    expect(input(MIXER)?.syncOffsetMs).toBe(400)
    await mixingTool(request, 'obs_sync_profile_delete', { name: 'Balcony' })
    for (const name of ['Lapel', 'Balcony']) {
      live.splice(
        live.findIndex((i) => i.sourceName === name),
        1,
      )
      obs.inputs.splice(
        obs.inputs.findIndex((i) => i.inputName === name),
        1,
      )
    }
  })

  test('put back: an OBS that played the mix already plays it again', async ({
    request,
  }) => {
    const own = [input(MIXER), input(MIC), input('Close-up')] as FakeInput[]
    const [mixer, , closeUp] = own
    mixer.muted = true
    // A camera with a sound of its own, beside the mix as the microphone is.
    closeUp.audio = true
    await mixingTool(request, 'broadcast_enable', { enabled: true })
    await mixingTool(request, 'broadcast_output', { target: 'obs' })
    // As v0.1.119 left it: the mix went to OBS by its Output, and nobody chose OBS's sound here.
    const played = await request.post('/api/settings/app_settings', {
      data: {
        key: 'obs_sound',
        value: JSON.stringify({ source: 'church-hub' }),
      },
    })
    expect(played.ok(), await played.text()).toBe(true)
    await mix.play(request)
    await expect
      .poll(async () => (await sound(request)).source)
      .toBe('church-hub')
    // An update changes nothing there: the microphone beside the mix stays.
    expect(heardNow()).toEqual([MIX, MIC])
    await choose(request, 'mixer')
    expect(heardNow()).toEqual([MIXER])
    await mix.stop(request)

    await Promise.all([
      mixingTool(request, 'obs_sound_put_back'),
      mix.play(request),
    ])
    await look(request)
    expect(heardNow()).toEqual([MIX, MIC])
    expect(own.map(({ muted }) => muted)).toEqual([true, false, false])
    expect(await sound(request)).toMatchObject({
      source: 'church-hub',
      setSince: null,
    })
    await mix.stop(request)
    await mixingTool(request, 'broadcast_output', { target: 'none' })
    await expect.poll(heardNow).toEqual([MIC, MIXER])
    closeUp.audio = false
  })

  test('an input of the mixer in each scene: no scene is left silent', async ({
    request,
  }) => {
    const SECOND = 'Mixer 2 (X32 USB)'
    // Of another device, and the first in OBS's list.
    obs.inputs.unshift({
      ...(input(MIXER) as FakeInput),
      inputName: SECOND,
      settings: { device_id: 'an old card' },
    })
    const inIntro = obs.scenes
      .get('Intro')
      ?.find(({ sourceName }) => sourceName === MIXER)
    if (!inIntro) throw new Error('the stand-in has no mixer in Intro')
    inIntro.sourceName = SECOND
    await choose(request, 'mixer')
    for (const scene of ['Intro', 'Live']) {
      obs.show(scene)
      expect(heardNow(), scene).toEqual([OURS])
    }
    // Made like the one the stream heard as it was chosen, with which Church Hub made it.
    expect(input(OURS)?.settings).toEqual({
      ...input(MIXER)?.settings,
      church_hub: expect.stringMatching(/./),
    })
    await mixingTool(request, 'obs_sound_put_back')
    expect(heardNow()).toEqual([MIC, MIXER])
    obs.show('Intro')
    expect(heardNow()).toEqual([MIC, SECOND])
  })

  test('an OBS without the mixer gets an input from the right device, or a refusal', async ({
    request,
  }) => {
    others.push(obs)
    obs = await startFakeObsSync()
    obs.inputs.splice(
      obs.inputs.findIndex((i) => i.inputName === MIXER),
      1,
    )
    for (const [name, items] of obs.scenes) {
      obs.scenes.set(
        name,
        items.filter((i) => i.sourceName !== MIXER),
      )
    }
    await connectObs(request, obs)
    await useChurchHub(request)

    const refused = await request.post('/api/mixing/tools/obs_sound_set', {
      data: { source: 'mixer' },
    })
    expect(refused.status()).toBe(409)
    expect((await refused.json()).data.text.key).toBe('obsSound.noMixerInput')
    expect(input(OURS)).toBeUndefined()
    expect(heardNow()).toEqual([MIX])

    // The mixer's channels in pairs: the pair with the mixer's own mix (the backup's channels).
    const device = (itemName: string) => ({
      itemName,
      itemValue: `{${itemName}}`,
      itemEnabled: true,
    })
    obs.devices.push(
      device('Microphone (Webcam)'),
      device('IN 1-2 (BEHRINGER X-USB)'),
      device('IN 9-10 (BEHRINGER X-USB)'),
    )
    const { config } = await mixingTool<{
      config: { output: Record<string, unknown> }
    }>(request, 'broadcast_get')
    await mixingTool(request, 'broadcast_apply', {
      label: 'Backup',
      config: { ...config, output: { ...config.output, backup: [9, 10] } },
    })
    const from = obs.heard.length
    await choose(request, 'mixer')
    expect(heardNow()).toEqual([OURS])
    heardOnce(obs.heard.slice(from))
    expect(input(OURS)?.settings.device_id).toBe('{IN 9-10 (BEHRINGER X-USB)}')
    for (const [name, items] of obs.scenes) {
      expect(
        items.map((i) => i.sourceName),
        name,
      ).toContain(OURS)
    }
    await mix.stop(request)
    await mixingTool(request, 'obs_sound_put_back')
    expect(input(OURS)).toBeUndefined()
  })

  test('a new OBS gets Church Hub’s sound by itself, but not where someone was asked or put OBS back', async ({
    request,
  }) => {
    others.push(obs)
    obs = await startFakeObsSync()
    obs.inputs.splice(0, obs.inputs.length)
    for (const name of obs.scenes.keys()) obs.scenes.set(name, [])
    await forgetObsSound(request)
    // "Use in OBS" asks its question while OBS connects: the answer is the person's.
    await mixingTool(request, 'obs_sound_set', { source: null })
    await connectObs(request, obs)
    await look(request)
    expect(changesAsked(obs)).toEqual([])

    await forgetObsSound(request)
    await Promise.all([look(request), mix.play(request)])
    await expect.poll(heardNow).toEqual([MIX])
    expect((await sound(request)).source).toBe('church-hub')
    await mix.stop(request)

    await mixingTool(request, 'obs_sound_put_back')
    const asked = changesAsked(obs).length
    await connectObs(request, obs)
    await look(request)
    expect(
      changesAsked(obs)
        .slice(asked)
        .map(({ requestType }) => requestType),
    ).not.toContain('CreateInput')
    expect(input(MIX)).toBeUndefined()
  })
})
