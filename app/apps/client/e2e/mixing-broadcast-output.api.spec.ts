import type { ChildProcess } from 'node:child_process'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { killAndWait } from './helpers/kill-and-wait'
import { forgetObsSound } from './helpers/mix-in-obs'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { readFeed } from './helpers/read-feed'

/**
 * The broadcast mix's output to OBS (CH-299, CH-382): Church Hub serves the
 * mix on this computer, always the same time behind, and makes a Media Source
 * in every OBS scene that reads it. An OBS set up by v0.1.118 (two sources
 * over SRT) is brought to it. While it is on air, the assistant can't take the
 * output apart, and its level steps are capped. Against the practice mixer's
 * card, the bundled FFmpeg (a stand-in for OBS reading the feed) and a mock
 * OBS.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MIX = 'Church Hub · Broadcast mix'
const BACKUP = 'Church Hub · Backup'
const OLD_SOUNDS = 'obs_old_sounds'

interface Feed {
  port: number
  state: string
  restarts: number
  firstSoundAtMs: number | null
}

interface OutputStatus {
  feeds?: Feed[]
  obs?: { otherAudio: string[] } | null
}

let obs: MockObs
let savedObsConfig: Record<string, unknown>
const callers: ChildProcess[] = []

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const output = async (request: APIRequestContext) =>
  (await tool<{ output: OutputStatus }>(request, 'broadcast_status', {})).output

const feed = async (request: APIRequestContext) =>
  (await output(request)).feeds?.[0]

const feedUrl = (port: number) => `http://127.0.0.1:${port}/mix.wav`

const muted = (name: string) =>
  obs.inputs().find((input) => input.inputName === name)?.muted

test.describe('Mixing: the broadcast mix goes to OBS', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)

    obs = await startMockObs({ scenes: ['Live', 'Songs'], answerAfterMs: 20 })
    obs.addInput({
      inputName: 'Mic/Aux',
      inputKind: 'pulse_input_capture',
      inputSettings: {},
      muted: false,
    })
    for (const inputName of [MIX, BACKUP]) {
      obs.addInput({
        inputName,
        inputKind: 'ffmpeg_source',
        inputSettings: {
          input: 'srt://127.0.0.1:9?mode=caller&latency=120000',
          input_format: 'mpegts',
        },
        muted: inputName === BACKUP,
      })
    }
    // What the update to this version notes: that OBS's sounds are its own.
    const databaseId = (await request.get('/health')).headers()[
      'x-church-hub-database'
    ]
    const noted = await request.post('/api/settings/app_settings', {
      data: {
        key: OLD_SOUNDS,
        value: JSON.stringify({ databaseId, ports: [9], straight: false }),
      },
    })
    expect(noted.ok(), await noted.text()).toBe(true)
    savedObsConfig = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data
    await request.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: obs.port, password: '' },
    })
    expect((await request.post('/api/livestream/obs/connect')).ok()).toBe(true)
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/livestream/obs/status')).json()).data
            .connected,
      )
      .toBe(true)
  })

  test.afterAll(async ({ request }) => {
    await killAndWait(callers)
    await tool(request, 'broadcast_output', { target: 'none' })
    await tool(request, 'broadcast_enable', { enabled: false })
    await forgetObsSound(request)
    await request.delete(`/api/settings/app_settings/${OLD_SOUNDS}`)
    await request.post('/api/livestream/obs/disconnect')
    await request.put('/api/livestream/obs/config', { data: savedObsConfig })
    await obs.close()
  })

  test('keeps one Media Source in every scene, reading this computer, in place of the two of v0.1.118', async ({
    request,
  }) => {
    const { config } = await tool<{
      config: Record<string, unknown> & { output: Record<string, unknown> }
    }>(request, 'broadcast_get', {})
    await tool(request, 'broadcast_apply', {
      label: 'Output to OBS',
      config: {
        ...config,
        channels: [
          { name: 'Voice', source: 9, follow: 'alwaysOn' },
          { name: 'Keys', source: 5, follow: 'alwaysOn' },
        ],
        profiles: [],
        rules: { scenes: {}, modes: {} },
        output: { target: 'obs', port: 0, bitrateKbps: 128, backup: [9] },
      },
    })
    await tool(request, 'broadcast_enable', { enabled: true })

    await expect
      .poll(async () => (await feed(request))?.state, { timeout: 20_000 })
      .toBe('listening')
    const port = (await feed(request))?.port as number
    expect(port).toBeGreaterThan(0)

    await expect
      .poll(() => obs.sceneItems())
      .toEqual({ Live: [MIX], Songs: [MIX] })
    expect(obs.inputs().map((input) => input.inputName)).toEqual([
      'Mic/Aux',
      MIX,
    ])
    expect(obs.inputs().find((i) => i.inputName === MIX)).toMatchObject({
      inputKind: 'ffmpeg_source',
      muted: false,
      inputSettings: { input: feedUrl(port), input_format: 'wav' },
    })
    // OBS's own microphone, in none of its scenes: reported, never muted.
    expect((await output(request)).obs?.otherAudio).toEqual(['Mic/Aux'])
    expect(muted('Mic/Aux')).toBe(false)
  })

  test('OBS reads the feed, and reads it again after it dropped', async ({
    request,
  }) => {
    const { port } = (await feed(request)) as Feed
    const read = async (restarts: number) => {
      const from = Date.now()
      callers.push(readFeed(port))
      await expect
        .poll(() => feed(request), { timeout: 15_000 })
        .toMatchObject({ state: 'connected', restarts })
      // OBS starts a fixed time behind: Church Hub knows when that sound came.
      const first = (await feed(request))?.firstSoundAtMs as number
      expect(first).toBeGreaterThan(from - 250)
      expect(first).toBeLessThan(Date.now() - 150)
    }
    await read(0)

    const dropped = await request.post('/api/mixing/test/broadcast-feed-drop')
    expect(dropped.status(), await dropped.text()).toBe(200)
    await expect.poll(async () => (await feed(request))?.state).toBe('down')
    await read(1)
    expect(muted(MIX)).toBe(false)
  })

  test('on air, the assistant cannot take the output apart and its level steps are capped', async ({
    request,
  }) => {
    const write = (changes: object[]) =>
      request.post('/api/mixing/test/broadcast-write', {
        data: { source: 'ai', reason: 'e2e', changes },
      })

    const refused = await write([
      {
        param: 'output',
        value: JSON.stringify({
          target: 'none',
          port: 0,
          bitrateKbps: 128,
          backup: [],
        }),
      },
    ])
    expect(refused.status()).toBe(409)
    expect(await refused.text()).toContain('On air')

    const step = await write([{ at: 'Keys', param: 'faderDb', value: -30 }])
    expect(step.status(), await step.text()).toBe(200)
    const { skipped } = (await step.json()).data as {
      skipped: { skipReason: string }[]
    }
    expect(skipped.map((s) => s.skipReason)).toEqual(['step_too_large'])

    // The assistant writes once in 10 s, and the spec before this one may just have.
    await expect
      .poll(
        async () => {
          const small = await write([
            { at: 'Keys', param: 'faderDb', value: -6 },
          ])
          return (await small.json()).data.applied.length
        },
        { timeout: 15_000 },
      )
      .toBe(1)
  })

  test('takes its Media Sources out of OBS when the output goes elsewhere', async ({
    request,
  }) => {
    await tool(request, 'broadcast_output', { target: 'none' })
    await expect
      .poll(() => obs.inputs().map((input) => input.inputName))
      .toEqual(['Mic/Aux'])
  })
})
