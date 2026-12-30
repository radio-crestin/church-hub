import { type APIRequestContext, expect, test } from '@playwright/test'

import { type FakeObsSync, startFakeObsSync } from './helpers/fake-obs-sync'
import {
  connectMixAndObs,
  connectObs,
  MIX,
  mixInObs,
  mixingTool,
  mixOutput,
} from './helpers/mix-in-obs'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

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
/** How much later the card's sound comes to the mix than to OBS (hold/estimateMix.ts). */
const CARD_LATER_MS = 20
/** How long OBS ran when Church Hub connected, and the slow card's clock: its sound slipped by 36 ms since. */
const UP_MS = 60 * 60_000
const SLOW_PPM = -10
/**
 * A card so slow that by now OBS is about to put its sound back on the computer's clock: 58 of the 70 ms it lets pass.
 * Its clock is read up to 4 ms off on a busy computer: 58 is that far from both the 65 ms where OBS may do so for
 * sound that comes on time, and the 52 ms for sound that comes `LATE_MS` late.
 */
const NEAR_RESET_MS = 58
const NEAR_RESET_PPM = (-NEAR_RESET_MS / UP_MS) * 1e6
const LATE_MS = 20
/** The card's sound on a calm computer, which is what a look sees unless its test says otherwise. */
const ON_TIME_MS = 1
const SLIPPED_MS = -36
/** The stand-in answers over a socket: its cursor is read a moment late. */
const NEAR_MS = 15

let obs: FakeObsSync
let disconnect: (request: APIRequestContext) => Promise<void>
const mix = mixInObs(() => obs)

const mixerInput = () => {
  const found = obs.inputs.find((i) => i.inputName === MIXER)
  if (!found) throw new Error('the stand-in has no mixer input')
  return found
}
const offset = (name: string) =>
  obs.inputs.find((i) => i.inputName === name)?.syncOffsetMs

const soundSync = async (request: APIRequestContext) =>
  (await mixingTool<{ soundSync: object | null }>(request, 'obs_status'))
    .soundSync

/**
 * One look at OBS's sound, as Church Hub takes every 20 s: which way it follows the card's clock. `lateMs`: how late the
 * card's sound comes, for the server's own looks too: never what this computer measures (null), which is busy with other
 * tests. `cardPpm`: how fast the card's clock is known to run; null: not known.
 */
async function look(
  request: APIRequestContext,
  lateMs: number | null = ON_TIME_MS,
  cardPpm?: number | null,
): Promise<string | null> {
  const res = await request.post('/api/mixing/test/obs-sound-look', {
    data: { lateMs, cardPpm },
  })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).data.card?.run ?? null
}

/** The devices OBS was told to open for the mixer's own input since the last call, one after the other. */
function reopened(): unknown[] {
  return obs.requests
    .splice(0)
    .filter(
      ({ requestType, requestData }) =>
        requestType === 'SetInputSettings' && requestData.inputName === MIXER,
    )
    .map(
      ({ requestData }) =>
        (requestData.inputSettings as Record<string, unknown>).device_id,
    )
}

/** Off air, once a stall is over, OBS is told to open the mixer's card again. */
const opensAgain = (request: APIRequestContext, devices: unknown[]) =>
  expect
    .poll(
      async () => {
        const run = await look(request)
        const got = reopened()
        console.log(`BITE ${new Date().toISOString()} ${run} ${JSON.stringify(got)}`)
        return got
      },
      { timeout: 15_000 },
    )
    .toEqual(devices)

/** A page that shows OBS's sound, as the server knows it: `told`, whether it was told since the last call to read again. */
async function openMixingPage(baseURL: string) {
  const socket = new WebSocket(`${baseURL.replace(/^http/, 'ws')}/ws`)
  let told = false
  socket.onmessage = ({ data }) => {
    const { type, payload } = JSON.parse(String(data))
    if (type === 'mixing_changed' && payload.what === 'obs_sync') told = true
  }
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  socket.send(
    JSON.stringify({ type: 'mixing_subscribe', payload: { on: true } }),
  )
  return {
    told: () => {
      const was = told
      told = false
      return was
    },
    close: () => socket.close(),
  }
}

async function setOutput(request: APIRequestContext, target: 'obs' | 'none') {
  await mixingTool(request, 'broadcast_output', { target })
  await expect
    .poll(() => obs.inputs.some((i) => i.inputName === MIX))
    .toBe(target === 'obs')
}

/** How late the mix is in an OBS that plays it `behindMs` behind the feed. */
async function mixDelay(request: APIRequestContext, behindMs: number) {
  const latency = (await mixOutput(request))?.latencyMs
  return (latency?.mixMs ?? 0) + (latency?.queueMs ?? 0) + behindMs
}

/**
 * The mix settles at the offset the mixer's input would have (`straightMs`), less what it is later. On a busy computer
 * one look hears OBS up to 20 ms off, and the next puts that right.
 */
const mixSettles = (request: APIRequestContext, straightMs: number) =>
  expect
    .poll(async () => {
      await look(request)
      const later = (await mixDelay(request, 190)) + CARD_LATER_MS
      return Math.abs((offset(MIX) ?? 0) - (straightMs - later))
    })
    .toBeLessThan(NEAR_MS)

test.describe('Mixing: OBS’s sound stays lined up with the cameras', () => {
  test.beforeAll(async ({ request }) => {
    obs = await startFakeObsSync()
    disconnect = await connectMixAndObs(request, obs)
    // First another computer's OBS, started now, where an input of the same name was made: none of this one's.
    obs.tellMade(MIXER)
    await mixingTool(request, 'obs_status')
    // Nor is the card's clock known yet, whatever ran on this server before.
    await look(request, ON_TIME_MS, null)
    obs.setUpMs(UP_MS)
    await connectObs(request, obs)
    await mixingTool(request, 'broadcast_enable', { enabled: true })
    // Another spec file lined up the sounds of its own stand-in.
    const fresh = await request.post('/api/mixing/test/obs-sound-look', {
      data: { fresh: true },
    })
    expect(fresh.ok(), await fresh.text()).toBe(true)
  })

  test.afterAll(async ({ request }) => {
    await look(request, null)
    await mix.stop(request)
    await disconnect(request)
    await obs.close()
  })

  test('in an OBS that ran for long, what a slow card slipped by is no part of the mix’s offset, nor left out of the mixer’s', async ({
    request,
  }) => {
    const mixer = mixerInput()
    const at = obs.inputs.indexOf(mixer)
    const profile = { name: 'An hour later' }
    /** Lined up as it is in OBS now. */
    const lineUp = async () => {
      await mixingTool(request, 'obs_sync_profile_save', profile)
      await mixingTool(request, 'obs_sync_profile_apply', profile)
    }
    mixer.syncOffsetMs = 400
    await lineUp()
    await look(request, ON_TIME_MS, SLOW_PPM)
    await setOutput(request, 'obs')
    await mix.play(request, 190)
    await look(request)
    await mixSettles(request, 400 + SLIPPED_MS)
    const mixAt = offset(MIX) ?? 0
    const later = (await mixDelay(request, 190)) + CARD_LATER_MS

    // The other way: the mix is lined up, and the mixer's input never was.
    await mixingTool(request, 'obs_sync_undo')
    mixer.syncOffsetMs = 0
    obs.inputs.splice(at, 1)
    await lineUp()
    obs.inputs.splice(at, 0, mixer)
    await mixingTool(request, 'obs_sound_set', { source: 'mixer' })
    expect(
      Math.abs(mixer.syncOffsetMs - (mixAt + later - SLIPPED_MS)),
      'the mixer’s input gets the mix’s, more what that is later',
    ).toBeLessThan(NEAR_MS)

    // As it was: nothing lined up, the mix out of OBS, the card's clock not known.
    await mixingTool(request, 'obs_sound_put_back')
    await mix.stop(request)
    await setOutput(request, 'none')
    await mixingTool(request, 'broadcast_enable', { enabled: true })
    await mixingTool(request, 'obs_sync_undo')
    await mixingTool(request, 'obs_sync_profile_delete', profile)
    await look(request, ON_TIME_MS, null)
    obs.setUpMs(0)
    mixer.muted = false
  })

  test('where OBS may have put a slow card’s sound back or not, it is kept half way: the later sound comes here, the sooner', async ({
    request,
  }) => {
    const mixer = mixerInput()
    const profile = { name: 'Near the reset' }
    /** Ten looks: how late the card's sound usually comes. */
    const usually = async (lateMs: number) => {
      for (let n = 0; n < 10; n++) await look(request, lateMs, NEAR_RESET_PPM)
      return mixer.syncOffsetMs
    }
    mixer.syncOffsetMs = 400
    await mixingTool(request, 'obs_sync_profile_save', profile)
    await mixingTool(request, 'obs_sync_profile_apply', profile)
    // During a stream, when OBS can't be told to open the card again.
    obs.setStreaming(true)
    await expect
      .poll(() => look(request), { timeout: 30_000 })
      .toMatch(/^watch \d+$/)

    expect(await usually(ON_TIME_MS), 'on time: not put back yet').toBe(400)
    const halfWay = 400 - (NEAR_RESET_MS - 35)
    expect(Math.abs((await usually(LATE_MS)) - halfWay)).toBeLessThan(NEAR_MS)

    obs.setStreaming(false)
    await mixingTool(request, 'obs_sync_undo')
    await mixingTool(request, 'obs_sync_profile_delete', profile)
    await usually(ON_TIME_MS)
    await look(request, ON_TIME_MS, null)
  })

  test('the mix starts from the offset the mixer’s input had, less what it is later', async ({
    request,
  }) => {
    // Lined up by hand in OBS, long ago.
    const mixer = mixerInput()
    mixer.syncOffsetMs = 400
    await setOutput(request, 'obs')
    obs.requests.splice(0)
    await mix.play(request, 190)
    // The look every 20 s, just as OBS begins to read the mix: one lines it up, once.
    await Promise.all([look(request), look(request)])
    const fromZero = obs.requests.filter(
      ({ requestType, requestData }) =>
        requestType === 'SetInputAudioSyncOffset' &&
        requestData.inputName === MIX &&
        requestData.inputAudioSyncOffset === 1,
    )
    expect(fromZero).toHaveLength(1)
    // 1 ms is only on the way there: OBS ignores the first change from 0.
    await mixSettles(request, 400)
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

    // A Church Hub that is busy, as while it starts, reads OBS's answers late: that is no delay of the sound's.
    const lined = offset(MIX) ?? 0
    obs.setCursorLate(80)
    await look(request)
    obs.setCursorLate(0)
    expect(Math.abs((offset(MIX) ?? 0) - lined)).toBeLessThan(NEAR_MS)
  })

  test('read again at the same delay: OBS is made to play it at its offset again, which is no change in OBS', async ({
    request,
  }) => {
    const before = offset(MIX)
    await mix.stop(request)
    await mix.play(request, 250)
    await expect
      .poll(
        async () => {
          // Asked all along: its offset moves by 1 ms and back.
          expect(await soundSync(request)).toMatchObject({ again: null })
          return obs.inputs.find((i) => i.inputName === MIX)?.playsAtMs
        },
        { timeout: 15_000, intervals: [20] },
      )
      .toBe(before)
    expect(offset(MIX)).toBe(before)
  })

  test('the mix leaves OBS and comes back with its offset', async ({
    request,
  }) => {
    const before = offset(MIX) ?? 0
    /** But for the 1 ms it is moved by on its way (retakeOffset), which may fall at any of these moments. */
    const movedBy = () => Math.abs((offset(MIX) ?? 0) - before)
    await mix.stop(request)
    await look(request)
    expect(movedBy(), 'its delay is not known now').toBeLessThanOrEqual(1)
    await setOutput(request, 'none')
    await setOutput(request, 'obs')
    await expect.poll(movedBy).toBeLessThanOrEqual(1)
  })

  test('an offset changed in OBS is the user’s: left alone, and the camera test is asked for', async ({
    request,
  }) => {
    const input = obs.inputs.find((i) => i.inputName === MIX)
    if (!input) throw new Error('the mix is not in OBS')
    const right = input.syncOffsetMs
    input.syncOffsetMs = 33
    await mix.play(request, 400)
    // Known once the mixer's own sound is muted there: OBS plays one sound then.
    await expect
      .poll(() => soundSync(request))
      .toMatchObject({ again: 'changedInObs' })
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
    baseURL,
  }) => {
    const card = () => look(request)
    // Lined up by the profile, together with the mix: its card is followed while OBS plays the mix, too.
    await expect.poll(card, { timeout: 30_000 }).toMatch(/^watch \d+$/)

    await mixingTool(request, 'obs_sound_set', { source: 'mixer' })
    expect(await soundSync(request)).toMatchObject({ name: MIXER })
    await expect.poll(card, { timeout: 30_000 }).toMatch(/^watch \d+$/)

    // How late OBS plays it since it opened the card isn't known: off air, it opens the card again, once.
    const device = mixerInput().settings.device_id
    expect(device).toBeTruthy()
    const again = ['church-hub-closed', device]
    await opensAgain(request, again)
    await look(request)
    // A busy computer is no stalled one.
    await look(request, 30)
    expect(reopened()).toEqual([])
    // What the page said before: the last test's new camera.
    expect(await soundSync(request)).toMatchObject({ again: 'newCamera' })

    // Live, the page says that the sound may be late, and OBS is left alone; off air it is put right.
    const live = async () =>
      (await mixingTool<{ live: boolean }>(request, 'obs_sound')).live
    const pages = await openMixingPage(baseURL as string)
    obs.setStreaming(true)
    await expect.poll(live).toBe(true)
    pages.told()
    await look(request, 90)
    await expect.poll(pages.told, 'open pages show it').toBe(true)
    pages.close()
    expect(await soundSync(request)).toMatchObject({
      name: MIXER,
      again: 'stalled',
    })
    await look(request)
    expect(reopened()).toEqual([])
    obs.setStreaming(false)
    await expect.poll(live).toBe(false)
    await opensAgain(request, again)
    expect(await soundSync(request)).toMatchObject({ again: 'newCamera' })
  })

  test('OBS always gets the mixer’s card back', async ({ request }) => {
    const { settings } = mixerInput()
    const device = settings.device_id
    /** The computer stalls, then is calm: OBS closes the card, for half a second. `over`: Church Hub's look then. */
    const closes = async () => {
      let over: Promise<unknown> | null = null
      let looks = 0
      await expect
        .poll(
          () => {
            over ??= look(request, looks++ % 2 ? ON_TIME_MS : 90).finally(
              () => {
                over = null
              },
            )
            return settings.device_id
          },
          { intervals: [50], timeout: 15_000 },
        )
        .toBe('church-hub-closed')
      return { over }
    }

    // A camera test begins while Church Hub has OBS open the card again.
    const opening = await closes()
    await mixingTool(request, 'obs_sync_start')
    await opening.over
    expect(settings.device_id).toBe(device)
    await mixingTool(request, 'obs_sync_cancel')

    // OBS is closed meanwhile, and saved it without its card.
    const cut = await closes()
    obs.dropClients()
    await cut.over
    await expect.poll(() => settings.device_id).toBe(device)
    settings.device_id = 'church-hub-closed'
    await expect
      .poll(() => settings.device_id, { timeout: 15_000 })
      .toBe(device)

    // The card is followed again, a few seconds after OBS came back.
    await expect
      .poll(() => look(request), { timeout: 15_000 })
      .toMatch(/^watch \d+$/)

    // One on the computer's default card has none among its settings.
    delete settings.device_id
    reopened()
    await look(request, 90)
    await opensAgain(request, ['church-hub-closed', 'default'])
    settings.device_id = device
  })

  test('a camera test measures from a new start; what it heard of a computer that stalled counts till the next one', async ({
    request,
  }) => {
    const again = ['church-hub-closed', mixerInput().settings.device_id]
    const measure = async (meanwhile?: () => Promise<unknown>) => {
      reopened()
      await mixingTool(request, 'obs_sync_start')
      expect(reopened()).toEqual(again)
      await mixingTool(request, 'obs_sync_signal', { event: 'ready' })
      await meanwhile?.()
      await mixingTool(request, 'obs_sync_signal', { event: 'done' })
      const waitSeconds = 120
      test.setTimeout(test.info().timeout + waitSeconds * 1000)
      expect(
        await mixingTool(request, 'obs_sync_status', { waitSeconds }),
      ).toMatchObject({ status: 'measured' })
    }
    // Stalled before it, not during it.
    await look(request, 90)
    await measure()
    await mixingTool(request, 'obs_sync_apply')
    expect(await soundSync(request)).toMatchObject({
      name: MIXER,
      measuredAt: expect.any(String),
    })

    // Off air, OBS opened the card again before anyone applied what the test heard: measure it again.
    await measure(() => look(request, 90))
    await opensAgain(request, again)
    const saveAs = 'On a computer that stalled'
    const measureAgain = { name: MIXER, measuredAt: null, again: 'estimated' }
    await mixingTool(request, 'obs_sync_apply', { saveAs })
    expect(await soundSync(request)).toMatchObject(measureAgain)
    await mixingTool(request, 'obs_sync_profile_apply', { name: 'Sunday' })
    expect(await soundSync(request)).toMatchObject({
      measuredAt: expect.any(String),
    })
    await mixingTool(request, 'obs_sync_profile_apply', { name: saveAs })
    expect(await soundSync(request)).toMatchObject(measureAgain)
    await mixingTool(request, 'obs_sync_profile_apply', { name: 'Sunday' })
    await mixingTool(request, 'obs_sync_profile_delete', { name: saveAs })
  })

  test('back to Church Hub’s mix, which was lined up too', async ({
    request,
  }) => {
    await Promise.all([
      mixingTool(request, 'obs_sound_set', { source: 'church-hub' }),
      mix.play(request),
    ])
    // Out of OBS then, the mix was lined up too.
    expect(await soundSync(request)).toMatchObject({
      name: MIX,
      measuredAt: expect.any(String),
    })

    // Put back, it plays the mixer's own input, as before the mix got there.
    await mixingTool(request, 'obs_sound_put_back')
    expect(await mixingTool(request, 'obs_sound')).toMatchObject({
      source: 'mixer',
      setSince: null,
    })
  })

  test('a mixer that was off is followed again as soon as it is back', async ({
    request,
  }) => {
    await mix.stop(request)
    // Put back, OBS has nothing lined up, as before the mix got there: its input is again.
    await mixingTool(request, 'obs_sync_profile_apply', { name: 'Sunday' })
    await request.post('/api/mixing/disconnect')
    expect(await look(request), 'no card to follow').toBeNull()
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    await expect
      .poll(() => look(request), { timeout: 30_000 })
      .toMatch(/^watch \d+$/)
  })
})
