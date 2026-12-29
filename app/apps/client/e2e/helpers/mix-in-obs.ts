import type { ChildProcess } from 'node:child_process'
import { type APIRequestContext, expect } from '@playwright/test'

import type { FakeInput, FakeObsSync } from './fake-obs-sync'
import { killAndWait } from './kill-and-wait'
import { connectFreshPracticeMixer } from './practice-mixer'
import { readFeed } from './read-feed'

export const MIX = 'Church Hub · Broadcast mix'

export interface MixFeed {
  port: number
  state: string
  firstSoundAtMs: number
}

/** Runs a mixing tool that is to answer `status`, and gives its data. */
export async function mixingTool<T = unknown>(
  request: APIRequestContext,
  name: string,
  data: object = {},
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).data as T
}

/** The broadcast mix's output as the server has it now; null while it goes nowhere. */
export async function mixOutput(request: APIRequestContext) {
  const { output } = await mixingTool<{
    output: {
      feeds: MixFeed[]
      latencyMs: { mixMs: number; queueMs: number }
    } | null
  }>(request, 'broadcast_status')
  return output
}

/** The stand-in OBS's playing of the broadcast mix: the bundled FFmpeg reads the feed as OBS's Media Source would. */
export function mixInObs(obs: () => FakeObsSync) {
  let reader: ChildProcess | null = null
  const feed = async (request: APIRequestContext) =>
    (await mixOutput(request))?.feeds[0]
  const stateOf = (request: APIRequestContext) => async () =>
    (await feed(request))?.state

  /** OBS opens the mix's Media Source, once it has one, and plays it `lagMs` behind the feed. */
  const play = async (request: APIRequestContext, lagMs = 190) => {
    const state = stateOf(request)
    obs().setMediaCursor(() => null)
    await expect
      .poll(() => obs().inputs.some((i) => i.inputName === MIX), {
        timeout: 15_000,
      })
      .toBe(true)
    // Down: whoever read it before is gone.
    await expect.poll(state, { timeout: 15_000 }).toMatch(/^(listening|down)$/)
    const { port } = (await feed(request)) as MixFeed
    if (reader) await killAndWait([reader])
    reader = readFeed(port)
    await expect.poll(state, { timeout: 15_000 }).toBe('connected')
    const input = obs().inputs.find((i) => i.inputName === MIX)
    // The sound of a feed that came back goes on where the old one ended: its offset is left out until it changes.
    if (input) input.playsAtMs = 0
    const { firstSoundAtMs } = (await feed(request)) as MixFeed
    obs().setMediaCursor(() => Date.now() - firstSoundAtMs - lagMs)
  }

  /** OBS's reading of the mix stops, as when it is closed. */
  const stop = async (request: APIRequestContext) => {
    if (reader) await killAndWait([reader])
    reader = null
    obs().setMediaCursor(() => null)
    await expect.poll(stateOf(request)).not.toBe('connected')
  }

  return { play, stop }
}

/** Both sounds, or none, for as long as OBS takes to be told: no service is live then. A fault stays far longer. */
const CHANGING_MS = 3_000

/** The room was heard twice, or not at all, only while OBS was being told. */
export function heardOnce(since: FakeObsSync['heard']): void {
  for (const [i, { at, names }] of since.entries()) {
    if (names.length === 1) continue
    const until = since[i + 1]?.at ?? Date.now()
    expect(until - at, `heard: ${names.join(' + ')}`).toBeLessThan(CHANGING_MS)
  }
}

/** The practice mixer with a mix of its channel 9, and Livestream connected to `obs`; the answer puts the settings back. */
export async function connectMixAndObs(
  request: APIRequestContext,
  obs: FakeObsSync,
): Promise<(request: APIRequestContext) => Promise<void>> {
  const res = await connectFreshPracticeMixer(request)
  expect(res.ok(), await res.text()).toBe(true)
  const { config } = await mixingTool<{ config: Record<string, unknown> }>(
    request,
    'broadcast_get',
  )
  await mixingTool(request, 'broadcast_apply', {
    label: 'A mix for OBS',
    config: {
      ...config,
      channels: [{ name: 'Voice', source: 9, follow: 'alwaysOn' }],
      profiles: [],
      rules: { scenes: {}, modes: {} },
    },
  })
  const saved = (await (await request.get('/api/livestream/obs/config')).json())
    .data
  await connectObs(request, obs)
  return async (then) => {
    // Whose sound OBS plays is the server's, which other spec files use too.
    const { setSince } = await mixingTool<{ setSince: number | null }>(
      then,
      'obs_sound',
    )
    if (setSince !== null) await mixingTool(then, 'obs_sound_put_back')
    await mixingTool(then, 'broadcast_output', { target: 'none' })
    await mixingTool(then, 'broadcast_enable', { enabled: false })
    await forgetObsSound(then)
    await then.post('/api/livestream/obs/disconnect')
    await then.put('/api/livestream/obs/config', { data: saved })
  }
}

/**
 * What `obs` was asked to change. Without the ask to save its scenes, which comes a second after a change: the last one
 * of another spec's OBS reaches this one.
 */
export const changesAsked = (obs: FakeObsSync) =>
  obs.requests.filter(
    ({ requestType }) => !/^(Get|SetSceneItemIndex$)/.test(requestType),
  )

/** Whose sound OBS played is forgotten, as on a computer that never had one. */
export async function forgetObsSound(
  request: APIRequestContext,
): Promise<void> {
  const res = await request.delete('/api/settings/app_settings/obs_sound')
  // 404: it was never set.
  expect([200, 404], await res.text()).toContain(res.status())
}

/** OBS has on disk how it plays now, so it comes back like that from a crash or a power cut. */
export async function savedInObs(obs: FakeObsSync): Promise<void> {
  const how = (inputs: FakeInput[]) =>
    inputs.map(({ inputName, muted, syncOffsetMs, filters }) => ({
      inputName,
      muted,
      syncOffsetMs,
      filters,
    }))
  await expect(() => expect(how(obs.saved())).toEqual(how(obs.inputs))).toPass({
    timeout: 15_000,
  })
}

/** Livestream connects to `obs`, in place of the OBS it had. */
export async function connectObs(
  request: APIRequestContext,
  { port }: FakeObsSync,
): Promise<void> {
  await request.post('/api/livestream/obs/disconnect')
  await request.put('/api/livestream/obs/config', {
    data: { host: '127.0.0.1', port, password: '' },
  })
  expect((await request.post('/api/livestream/obs/connect')).ok()).toBe(true)
  await expect
    .poll(
      async () =>
        (await (await request.get('/api/livestream/obs/status')).json()).data
          .connected,
    )
    .toBe(true)
}
