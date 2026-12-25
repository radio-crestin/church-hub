import { type APIRequestContext, expect, test } from '@playwright/test'

import { type FakeObsSync, startFakeObsSync } from './helpers/fake-obs-sync'
import {
  connectMixAndObs,
  MIX,
  mixInObs,
  mixingTool,
  mixOutput,
} from './helpers/mix-in-obs'

/**
 * The mixer's sound in OBS stays lined up with the cameras (CH-382): Church Hub's mix starts with the offset the
 * mixer's own input had, less what it is later; whenever OBS reads it again, its offset makes up for a delay that is
 * another one now; one changed by hand in OBS is left alone; and obs_status says when to measure again. Against the
 * practice mixer's card, the real feed (the bundled FFmpeg reads it as OBS would) and a stand-in OBS.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MIXER = 'Mixer (X32 USB)'
/** What of the mix's delay the mixer's own input has too (hold/estimateMix.ts). */
const STRAIGHT_MS = 10
/** The stand-in answers over a socket: its cursor is read a moment late. */
const NEAR_MS = 15

let obs: FakeObsSync
let disconnect: (request: APIRequestContext) => Promise<void>
const mix = mixInObs(() => obs)

const offset = (name: string) =>
  obs.inputs.find((i) => i.inputName === name)?.syncOffsetMs

const soundSync = async (request: APIRequestContext) =>
  (await mixingTool<{ soundSync: object | null }>(request, 'obs_status'))
    .soundSync

/** One look at OBS's sound, as Church Hub takes every 20 s: which way it follows the card's clock. */
async function look(request: APIRequestContext): Promise<string | null> {
  const res = await request.post('/api/mixing/test/obs-sound-look')
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).data.card?.run ?? null
}

async function setOutput(request: APIRequestContext, target: 'obs' | 'none') {
  await mixingTool(request, 'broadcast_output', { target })
  await expect
    .poll(() => obs.inputs.some((i) => i.inputName === MIX))
    .toBe(target === 'obs')
}

test.describe('Mixing: OBS’s sound stays lined up with the cameras', () => {
  test.beforeAll(async ({ request }) => {
    obs = await startFakeObsSync()
    disconnect = await connectMixAndObs(request, obs)
    await mixingTool(request, 'broadcast_enable', { enabled: true })
  })

  test.afterAll(async ({ request }) => {
    await mix.stop(request)
    await disconnect(request)
    await obs.close()
  })

  test('the mix starts from the offset the mixer’s input had, less what it is later', async ({
    request,
  }) => {
    // Lined up by hand in OBS, long ago.
    const mixer = obs.inputs.find((i) => i.inputName === MIXER)
    if (!mixer) throw new Error('the stand-in has no mixer input')
    mixer.syncOffsetMs = 400
    await setOutput(request, 'obs')
    await mix.play(request, 190)
    const latency = (await mixOutput(request))?.latencyMs
    const delay = (latency?.mixMs ?? 0) + (latency?.queueMs ?? 0) + 190
    // 1 ms is only on the way there: OBS ignores the first change from 0.
    await expect.poll(() => offset(MIX), { timeout: 15_000 }).toBeGreaterThan(1)
    expect(
      Math.abs((offset(MIX) ?? 0) - (400 - delay + STRAIGHT_MS)),
    ).toBeLessThan(NEAR_MS)
    expect(offset(MIXER), 'the user’s input is left alone').toBe(400)

    mixer.muted = true
    expect(await soundSync(request)).toMatchObject({
      name: MIX,
      measuredAt: null,
      again: 'estimated',
    })
  })

  test('once lined up, a delay that is another one now is made up for', async ({
    request,
  }) => {
    await mixingTool(request, 'obs_sync_profile_save', { name: 'Sunday' })
    await mixingTool(request, 'obs_sync_profile_apply', { name: 'Sunday' })
    expect(await soundSync(request)).toMatchObject({ name: MIX, again: null })
    const before = offset(MIX) ?? 0

    await mix.stop(request)
    await mix.play(request, 250)
    await expect
      .poll(() => Math.abs((offset(MIX) ?? 0) - (before - 60)), {
        timeout: 15_000,
      })
      .toBeLessThan(NEAR_MS)
    expect(await soundSync(request)).toMatchObject({ name: MIX, again: null })
  })

  test('read again at the same delay: OBS is made to play it at its offset again', async ({
    request,
  }) => {
    const before = offset(MIX)
    await mix.stop(request)
    await mix.play(request, 250)
    await expect
      .poll(() => obs.inputs.find((i) => i.inputName === MIX)?.playsAtMs, {
        timeout: 15_000,
      })
      .toBe(before)
    expect(offset(MIX)).toBe(before)
  })

  test('the mix leaves OBS and comes back with its offset', async ({
    request,
  }) => {
    const before = offset(MIX)
    await mix.stop(request)
    await look(request)
    expect(offset(MIX), 'its delay is not known now').toBe(before)
    await setOutput(request, 'none')
    await setOutput(request, 'obs')
    await expect.poll(() => offset(MIX)).toBe(before)
  })

  test('an offset changed in OBS is the user’s: left alone, and the camera test is asked for', async ({
    request,
  }) => {
    const input = obs.inputs.find((i) => i.inputName === MIX)
    if (!input) throw new Error('the mix is not in OBS')
    const right = input.syncOffsetMs
    input.syncOffsetMs = 33
    await mix.play(request, 400)
    expect(await soundSync(request)).toMatchObject({ again: 'changedInObs' })
    // Once OBS joined, it is made to play it at the offset it has, and Church Hub looks at it.
    await expect.poll(() => input.playsAtMs, { timeout: 15_000 }).toBe(33)
    await look(request)
    expect(input.syncOffsetMs).toBe(33)
    // Lined up and undone, it is what it was: not lined up.
    await mixingTool(request, 'obs_sync_profile_apply', { name: 'Sunday' })
    expect(await soundSync(request)).toMatchObject({ again: null })
    await mixingTool(request, 'obs_sync_undo')
    expect(input.syncOffsetMs).toBe(33)
    expect(await soundSync(request)).toMatchObject({ again: 'changedInObs' })

    input.syncOffsetMs = right
    expect(await soundSync(request)).toMatchObject({ again: null })
    obs.inputs.push({
      inputName: 'New camera',
      inputKind: 'dshow_input',
      settings: {},
      muted: false,
      syncOffsetMs: 0,
      filters: [],
      audio: false,
    })
    obs.scenes
      .get('Live')
      ?.push({ sceneItemId: 901, sourceName: 'New camera', enabled: true })
    expect(await soundSync(request)).toMatchObject({ again: 'newCamera' })
  })

  test('straight from the mixer: the mixer’s card is listened to, for OBS slips as its clock does', async ({
    request,
  }) => {
    const card = () => look(request)
    await expect.poll(card, { timeout: 15_000 }).toBe('mix')

    await mixingTool(request, 'obs_sound_set', { source: 'mixer' })
    // Lined up by the profile, together with the mix.
    expect(await soundSync(request)).toMatchObject({ name: MIXER })
    await expect.poll(card, { timeout: 30_000 }).toMatch(/^watch \d+$/)

    await Promise.all([
      mixingTool(request, 'obs_sound_set', { source: 'church-hub' }),
      mix.play(request),
    ])
    await expect.poll(card, { timeout: 15_000 }).toBe('mix')

    // It played the mix before anyone chose: put back, it still does.
    await mixingTool(request, 'obs_sound_put_back')
    expect(await mixingTool(request, 'obs_sound')).toMatchObject({
      source: 'church-hub',
      setSince: null,
    })
  })
})
