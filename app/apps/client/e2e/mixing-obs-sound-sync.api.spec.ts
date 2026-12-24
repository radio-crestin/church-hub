import type { ChildProcess } from 'node:child_process'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { type FakeObsSync, startFakeObsSync } from './helpers/fake-obs-sync'
import { killAndWait } from './helpers/kill-and-wait'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { spawnTracked } from './helpers/spawn-tracked'
import { TEST_FFMPEG } from './helpers/test-ffmpeg'

/**
 * The mixer's sound in OBS stays lined up with the cameras (CH-382): Church Hub's mix starts with the offset the
 * mixer's own input had, less what it is later; whenever OBS reads it again, its offset makes up for a delay that is
 * another one now; one changed by hand in OBS is left alone; and obs_status says when to measure again. Against the
 * practice mixer's card, the real feed (the bundled FFmpeg reads it as OBS would) and a stand-in OBS.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MIX = 'Church Hub · Broadcast mix'
const MIXER = 'Mixer (X32 USB)'
/** What of the mix's delay the mixer's own input has too (hold/estimateMix.ts). */
const STRAIGHT_MS = 10
/** The stand-in answers over a socket: its cursor is read a moment late. */
const NEAR_MS = 15

let obs: FakeObsSync
let savedObsConfig: Record<string, unknown>
let caller: ChildProcess | null = null

interface Feed {
  port: number
  state: string
  firstSoundAtMs: number
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function mixOutput(request: APIRequestContext) {
  const { output } = await tool<{
    output: {
      feeds: Feed[]
      latencyMs: { mixMs: number; queueMs: number }
    } | null
  }>(request, 'broadcast_status')
  return output
}

const feed = async (request: APIRequestContext) =>
  (await mixOutput(request))?.feeds[0]

const offset = (name: string) =>
  obs.inputs.find((i) => i.inputName === name)?.syncOffsetMs

const soundSync = async (request: APIRequestContext) =>
  (await tool<{ soundSync: object | null }>(request, 'obs_status')).soundSync

/** OBS opens the mix's Media Source and plays it `lagMs` behind the feed. */
async function obsReadsTheMix(request: APIRequestContext, lagMs: number) {
  obs.setMediaCursor(() => null)
  const { port } = (await feed(request)) as Feed
  const url = `http://127.0.0.1:${port}/mix.wav`
  caller = spawnTracked(
    TEST_FFMPEG,
    ['-hide_banner', '-loglevel', 'error', '-i', url, '-f', 'null', '-'],
    { stdio: 'ignore' },
  )
  await expect
    .poll(async () => (await feed(request))?.state, { timeout: 15_000 })
    .toBe('connected')
  const { firstSoundAtMs } = (await feed(request)) as Feed
  obs.setMediaCursor(() => Date.now() - firstSoundAtMs - lagMs)
}

async function obsLosesTheMix(request: APIRequestContext) {
  if (caller) await killAndWait([caller])
  await expect
    .poll(async () => (await feed(request))?.state, { timeout: 10_000 })
    .not.toBe('connected')
}

async function setOutput(request: APIRequestContext, target: 'obs' | 'none') {
  await tool(request, 'broadcast_output', { target })
  await expect
    .poll(() => obs.inputs.some((i) => i.inputName === MIX))
    .toBe(target === 'obs')
}

test.describe('Mixing: OBS’s sound stays lined up with the cameras', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)
    obs = await startFakeObsSync()
    savedObsConfig = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data
    await request.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: obs.port, password: '' },
    })
    expect((await request.post('/api/livestream/obs/connect')).ok()).toBe(true)
    const { config } = await tool<{ config: Record<string, unknown> }>(
      request,
      'broadcast_get',
    )
    await tool(request, 'broadcast_apply', {
      label: 'A mix for OBS',
      config: {
        ...config,
        channels: [{ name: 'Voice', source: 9, follow: 'alwaysOn' }],
        profiles: [],
        rules: { scenes: {}, modes: {} },
      },
    })
    await tool(request, 'broadcast_enable', { enabled: true })
  })

  test.afterAll(async ({ request }) => {
    if (caller) await killAndWait([caller])
    await tool(request, 'broadcast_output', { target: 'none' })
    await tool(request, 'broadcast_enable', { enabled: false })
    await request.post('/api/livestream/obs/disconnect')
    await request.put('/api/livestream/obs/config', { data: savedObsConfig })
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
    await obsReadsTheMix(request, 190)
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
    await tool(request, 'obs_sync_profile_save', { name: 'Sunday' })
    await tool(request, 'obs_sync_profile_apply', { name: 'Sunday' })
    expect(await soundSync(request)).toMatchObject({ name: MIX, again: null })
    const before = offset(MIX) ?? 0

    await obsLosesTheMix(request)
    await obsReadsTheMix(request, 250)
    await expect
      .poll(() => Math.abs((offset(MIX) ?? 0) - (before - 60)), {
        timeout: 15_000,
      })
      .toBeLessThan(NEAR_MS)
    expect(await soundSync(request)).toMatchObject({ name: MIX, again: null })
  })

  test('the mix leaves OBS and comes back with its offset', async ({
    request,
  }) => {
    const before = offset(MIX)
    await obsLosesTheMix(request)
    await setOutput(request, 'none')
    await setOutput(request, 'obs')
    await expect.poll(() => offset(MIX)).toBe(before)
  })

  test('an offset changed in OBS is the user’s: left alone, and the camera test is asked for', async ({
    request,
  }) => {
    const mix = obs.inputs.find((i) => i.inputName === MIX)
    if (!mix) throw new Error('the mix is not in OBS')
    const right = mix.syncOffsetMs
    mix.syncOffsetMs = 33
    await obsReadsTheMix(request, 400)
    expect(await soundSync(request)).toMatchObject({ again: 'changedInObs' })
    // Asked for by the settling after OBS joined, and done once OBS answered for the offset.
    const looks = () =>
      obs.requests.filter(
        (r) =>
          r.requestType === 'GetInputAudioSyncOffset' &&
          r.requestData.inputName === MIX,
      ).length
    const asked = looks()
    await expect.poll(looks, { timeout: 15_000 }).toBeGreaterThan(asked)
    expect(mix.syncOffsetMs).toBe(33)

    mix.syncOffsetMs = right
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
})
