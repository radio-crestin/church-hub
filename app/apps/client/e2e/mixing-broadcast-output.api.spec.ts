import type { ChildProcess } from 'node:child_process'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { killAndWait } from './helpers/kill-and-wait'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { spawnTracked } from './helpers/spawn-tracked'
import { TEST_FFMPEG } from './helpers/test-ffmpeg'

/**
 * The broadcast mix's output to OBS (CH-299): Church Hub serves the mix as an
 * SRT feed on this computer, with a backup feed beside it, and makes two
 * Media Sources in every OBS scene that read them (the backup muted). When
 * the mix feed drops, OBS plays the backup until the mix is back. While it is
 * on air, the assistant can't take the output apart, and its level steps are
 * capped. Against the practice mixer's card, the bundled FFmpeg (the feeds
 * and a stand-in for OBS reading one) and a mock OBS.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const MIX = 'Church Hub · Broadcast mix'
const BACKUP = 'Church Hub · Backup'

interface Feed {
  id: 'mix' | 'backup'
  port: number
  state: string
}

interface OutputStatus {
  feeds?: Feed[]
  obs?: { failedOver: boolean; otherAudio: string[] } | null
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

const feed = async (request: APIRequestContext, id: Feed['id']) =>
  (await output(request)).feeds?.find((f) => f.id === id)

const muted = (name: string) =>
  obs.inputs().find((input) => input.inputName === name)?.muted

/** What OBS's Media Source does: reads the feed as an SRT caller. */
function readFeed(port: number): void {
  callers.push(
    spawnTracked(
      TEST_FFMPEG,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        `srt://127.0.0.1:${port}?mode=caller&latency=120000`,
        '-f',
        'null',
        '-',
      ],
      { stdio: 'ignore' },
    ),
  )
}

test.describe('Mixing: the broadcast mix goes to OBS', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)

    obs = await startMockObs({ scenes: ['Live', 'Songs'] })
    obs.addInput({
      inputName: 'Mic/Aux',
      inputKind: 'pulse_input_capture',
      inputSettings: {},
      muted: false,
    })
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
    await request.post('/api/livestream/obs/disconnect')
    await request.put('/api/livestream/obs/config', { data: savedObsConfig })
    await obs.close()
  })

  test('makes two Media Sources in every scene, the backup muted, reading this computer', async ({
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
      .poll(async () => (await feed(request, 'mix'))?.state, {
        timeout: 20_000,
      })
      .toBe('listening')
    const port = (await feed(request, 'mix'))?.port as number
    expect(port).toBeGreaterThan(0)
    expect((await feed(request, 'backup'))?.port).toBe(port + 1)

    await expect
      .poll(() => obs.inputs().map((input) => input.inputName))
      .toEqual(expect.arrayContaining([MIX, BACKUP]))
    const inputs = obs.inputs()
    expect(inputs.find((i) => i.inputName === MIX)).toMatchObject({
      inputKind: 'ffmpeg_source',
      muted: false,
      inputSettings: {
        input: `srt://127.0.0.1:${port}?mode=caller&latency=120000`,
      },
    })
    expect(inputs.find((i) => i.inputName === BACKUP)).toMatchObject({
      muted: true,
      inputSettings: {
        input: `srt://127.0.0.1:${port + 1}?mode=caller&latency=120000`,
      },
    })
    for (const scene of ['Live', 'Songs']) {
      expect(obs.sceneItems()[scene], scene).toEqual(
        expect.arrayContaining([MIX, BACKUP]),
      )
    }
    // OBS's own microphone would play over the mix: reported, never muted.
    expect((await output(request)).obs?.otherAudio).toEqual(['Mic/Aux'])
    expect(muted('Mic/Aux')).toBe(false)
  })

  test('plays the backup when the mix feed drops, and the mix again once it is back', async ({
    request,
  }) => {
    const mix = (await feed(request, 'mix')) as Feed
    readFeed(mix.port)
    await expect
      .poll(async () => (await feed(request, 'mix'))?.state, {
        timeout: 15_000,
      })
      .toBe('connected')

    const dropped = await request.post('/api/mixing/test/broadcast-feed-drop', {
      data: { feed: 'mix' },
    })
    expect(dropped.status(), await dropped.text()).toBe(200)
    await expect.poll(() => muted(MIX), { timeout: 10_000 }).toBe(true)
    expect(muted(BACKUP)).toBe(false)
    expect((await output(request)).obs?.failedOver).toBe(true)

    // The feed starts again by itself; OBS reads it again.
    await expect
      .poll(async () => (await feed(request, 'mix'))?.state, {
        timeout: 15_000,
      })
      .toBe('listening')
    readFeed(mix.port)
    await expect.poll(() => muted(MIX), { timeout: 20_000 }).toBe(false)
    expect(muted(BACKUP)).toBe(true)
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

    const small = await write([{ at: 'Keys', param: 'faderDb', value: -6 }])
    expect((await small.json()).data.applied).toHaveLength(1)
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
