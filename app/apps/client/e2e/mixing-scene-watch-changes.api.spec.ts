import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { attach, ready, startShell } from './helpers/terminal-shell'

/**
 * Four AI Mixing tools brought to parity (CH-339), on the practice mixer
 * through their REST twins (`POST /api/mixing/tools/{name}`, the function MCP
 * calls):
 * - osc_watch_scene's `since`: the changes made between two calls come back,
 *   none lost, and a version from before a restart gets every strip;
 * - osc_list_changes' filters: agent, sessionId / terminalId (the Church Hub
 *   session an agent runs in), source (Church Hub's or AI Mixing's names),
 *   strip (a key, a kind or a console path) and since;
 * - osc_generate_spectrogram and its PNG twin: an older analyser recording by
 *   its id, kept after newer ones.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface Strip {
  id: string
  on: boolean
}

interface Watch {
  version: number
  full: boolean
  strips: Strip[]
  targets: string[]
}

interface Change {
  id: number
  source: string
  agent: string | null
  sessionId: string | null
  change: { target: { kind: string; number?: number } }
  mixer: { kind: string; id: string } | null
  at: number
}

async function call(
  request: APIRequestContext,
  name: string,
  input: object = {},
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  return { status: res.status(), body: await res.text() }
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const { status, body } = await call(request, name, input)
  expect(status, `${name} ${JSON.stringify(input)}: ${body}`).toBe(200)
  return JSON.parse(body).data as T
}

const channelOn = (request: APIRequestContext, channel: number, on: boolean) =>
  tool(request, 'osc_set_parameter', {
    address: `/ch/${String(channel).padStart(2, '0')}/mix/on`,
    value: on,
  })

test.describe('Mixing: scene watch, change filters and older spectrograms', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
  })

  test('osc_watch_scene since a version returns every change made after it', async ({
    request,
  }) => {
    const { version } = await tool<{ version: number }>(
      request,
      'osc_get_scene',
    )
    expect(version).toBeGreaterThanOrEqual(0)

    // Two changes between two calls: neither is lost.
    await channelOn(request, 7, false)
    await channelOn(request, 8, false)
    let watched: Watch | null = null
    await expect
      .poll(
        async () => {
          watched = await tool<Watch>(request, 'osc_watch_scene', {
            since: version,
            waitMs: 1000,
          })
          return watched.strips.map((strip) => strip.id)
        },
        { timeout: 10_000 },
      )
      .toEqual(expect.arrayContaining(['ch/07', 'ch/08']))
    const after = watched as unknown as Watch
    expect(after.full).toBe(false)
    expect(after.version).toBeGreaterThan(version)
    expect(after.strips.find((s) => s.id === 'ch/07')?.on).toBe(false)

    // A newer change after that version comes back alone.
    await channelOn(request, 9, false)
    await expect
      .poll(
        async () =>
          (
            await tool<Watch>(request, 'osc_watch_scene', {
              since: after.version,
              waitMs: 1000,
            })
          ).strips.map((strip) => strip.id),
        { timeout: 10_000 },
      )
      .toContain('ch/09')
    const latest = await tool<Watch>(request, 'osc_watch_scene', {
      since: after.version,
      waitMs: 0,
    })
    expect(latest.strips.map((s) => s.id)).not.toContain('ch/07')

    // A version from before a restart (above the current one): every strip.
    const stale = await tool<Watch>(request, 'osc_watch_scene', {
      since: latest.version + 1_000_000,
      waitMs: 0,
    })
    expect(stale.full).toBe(true)
    expect(stale.strips.length).toBeGreaterThan(30)

    for (const channel of [7, 8, 9]) await channelOn(request, channel, true)
  })

  test('osc_list_changes filters by agent, session, source, strip, mixer and time', async ({
    request,
    baseURL,
  }) => {
    const since = new Date().toISOString()
    // A person in Church Hub moves channel 4.
    await channelOn(request, 4, false)

    // An agent in a Church Hub session (its terminal's own token) moves channel 5.
    const terminalId = await startShell(request)
    try {
      const viewer = await attach(baseURL as string, request, terminalId)
      await ready(viewer)
      // The shell is PowerShell on Windows.
      viewer.type(
        process.platform === 'win32'
          ? '"tok[$env:CHURCH_HUB_AGENT_TOKEN]"\r'
          : 'echo "tok[$CHURCH_HUB_AGENT_TOKEN]"\r',
      )
      await expect.poll(() => viewer.output).toMatch(/tok\[chs_[\w-]+\]/)
      const token = viewer.output.match(/tok\[(chs_[\w-]+)\]/)?.[1]
      viewer.socket.close()
      const agent = await playwrightRequest.newContext({
        baseURL,
        storageState: { cookies: [], origins: [] },
        extraHTTPHeaders: {
          Authorization: `Bearer ${token}`,
          'X-Church-Hub-Agent': 'codex',
        },
      })
      try {
        await tool(agent, 'osc_set_parameter', {
          address: '/ch/05/mix/on',
          value: false,
          reason: 'E2E: the agent mutes channel 5',
        })
      } finally {
        await agent.dispose()
      }

      const list = async (filter: object) =>
        (
          await tool<{ changes: Change[] }>(request, 'osc_list_changes', {
            since,
            ...filter,
          })
        ).changes

      const bySession = await list({ sessionId: terminalId })
      expect(bySession.length).toBeGreaterThan(0)
      for (const change of bySession) {
        expect(change).toMatchObject({
          source: 'ai',
          agent: 'Codex',
          sessionId: terminalId,
        })
      }
      // terminalId is AI Mixing's name for the same session.
      expect((await list({ terminalId })).map((c) => c.id)).toEqual(
        bySession.map((c) => c.id),
      )
      expect(await list({ sessionId: 'no-such-session' })).toEqual([])
      const both = await call(request, 'osc_list_changes', {
        sessionId: terminalId,
        terminalId: 'another',
      })
      expect(both.status).toBe(400)

      // By agent, by source (Church Hub's name and AI Mixing's).
      expect((await list({ agent: 'Codex' })).map((c) => c.id)).toEqual(
        expect.arrayContaining(bySession.map((c) => c.id)),
      )
      const people = await list({ source: ['operator'] })
      expect(people.some((c) => c.change.target.number === 4)).toBe(true)
      expect(people.every((c) => c.source === 'operator')).toBe(true)
      expect((await list({ source: ['app'] })).map((c) => c.id)).toEqual(
        people.map((c) => c.id),
      )

      // By strip: a key, a console path, a kind.
      for (const strip of ['channel:5', 'ch/05']) {
        const ofStrip = await list({ strip })
        expect(ofStrip.length).toBeGreaterThan(0)
        expect(ofStrip.every((c) => c.change.target.number === 5)).toBe(true)
      }
      const channels = await list({ strip: 'ch' })
      expect(new Set(channels.map((c) => c.change.target.number))).toEqual(
        new Set([4, 5]),
      )
      expect(
        (await call(request, 'osc_list_changes', { strip: 'nowhere/1' }))
          .status,
      ).toBe(400)

      // By mixer: the practice console they went to, not the broadcast mix.
      const consoleId = bySession[0]?.mixer?.id as string
      expect(consoleId).toBeTruthy()
      expect((await list({ deviceId: consoleId })).map((c) => c.id)).toEqual(
        (await list({})).map((c) => c.id),
      )
      expect(await list({ deviceId: 'virtual' })).toEqual([])
      expect(
        (await call(request, 'osc_list_changes', { deviceId: 'no-such-mixer' }))
          .status,
      ).toBe(400)

      // By time: nothing after now.
      expect(
        await list({ since: new Date(Date.now() + 60_000).toISOString() }),
      ).toEqual([])
      expect(
        (await call(request, 'osc_list_changes', { since: 'yesterday' }))
          .status,
      ).toBe(400)
    } finally {
      await request.delete(`/api/mixing/terminals/${terminalId}`)
      await channelOn(request, 4, true)
      await channelOn(request, 5, true)
    }
  })

  test('the spectrogram tools read an older analyser recording by its id', async ({
    request,
  }) => {
    const record = async () => {
      await tool(request, 'osc_start_rta_recording', { intervalMs: 50 })
      // What it records: about sixteen samples.
      await new Promise((resolve) => setTimeout(resolve, 800))
      return tool<{ id: string; sampleCount: number }>(
        request,
        'osc_stop_rta_recording',
      )
    }
    const first = await record()
    expect(first.sampleCount).toBeGreaterThan(0)
    const second = await record()
    expect(second.id).not.toBe(first.id)

    // The latest is the default; the first is still there by its id.
    const latestText = await tool<string>(request, 'osc_generate_spectrogram')
    const firstText = await tool<string>(request, 'osc_generate_spectrogram', {
      recordingId: first.id,
    })
    expect(typeof firstText).toBe('string')
    expect(firstText.length).toBeGreaterThan(100)
    expect(latestText.length).toBeGreaterThan(100)

    const png = await request.post(
      '/api/mixing/tools/osc_generate_spectrogram_png',
      { data: { recordingId: first.id } },
    )
    expect(png.status(), await png.text()).toBe(200)
    expect(png.headers()['content-type']).toBe('image/png')
    expect((await png.body()).subarray(1, 4).toString()).toBe('PNG')

    // An unknown id says which are kept; a bad one is refused.
    const missing = await call(request, 'osc_generate_spectrogram', {
      recordingId: 'rec-1',
    })
    expect(missing.status).toBe(400)
    expect(missing.body).toContain(first.id)
    const bad = await call(request, 'osc_generate_spectrogram_png', {
      recordingId: '../../etc/passwd',
    })
    expect(bad.status).toBe(400)
  })
})
