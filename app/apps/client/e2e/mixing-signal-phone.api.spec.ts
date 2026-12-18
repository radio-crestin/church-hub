import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * The phone line check (CH-297) on the practice mixer: signal_phone_start
 * serves a test-signal page on the LAN, the phone (a LAN device with no
 * sign-in) reports
 * playing and "I'm at the mic" through the page's public routes,
 * signal_phone_check listens on the mic's channel and writes its advice on
 * the page, and signal_phone_summary compares mics of one model.
 */

type Data = Record<string, unknown> & {
  sessionId: string
  check: { verdict: string; level: { activeDbfs: number } }
  mics: { step: number; verdict: string; deviationDb?: number }[]
}

async function tool(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<Data> {
  const res = await request.post(`/api/mixing/tools/${name}`, {
    data: input,
    timeout: 90_000,
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data
}

/** A request from a phone on the church network, signed in to nothing. */
async function phone(path: string, data?: object) {
  const res = await rawRequest(lanBaseUrl(), path, {
    method: data ? 'POST' : 'GET',
    ...(data && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
  })
  const json = () => JSON.parse(res.body).data
  return { ...res, json }
}

const STEPS = [
  { label: 'Vocal Ana', channel: 13, model: 'SM58' },
  { label: 'Vocal Ion', channel: 14, model: 'SM58' },
  { label: 'Vocal Maria', channel: 15, model: 'SM58' },
  { label: 'Pulpit', channel: 4, model: 'Beta 58A' },
]

async function start(request: APIRequestContext): Promise<string> {
  const started = await tool(request, 'signal_phone_start', {
    title: 'Line check',
    signal: { kind: 'voice' },
    steps: STEPS,
  })
  expect(started.path).toBe(`/signal/${started.sessionId}`)
  return started.sessionId
}

test.describe('Mixing: the phone line check', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the page and its signal are public, the tools are not', async ({
    request,
  }) => {
    const id = await start(request)
    const view = await phone(`/api/mixing/signal/${id}`)
    expect(view.status).toBe(200)
    const page = view.json()
    expect(page.steps.map((step: { label: string }) => step.label)).toEqual(
      STEPS.map((step) => step.label),
    )
    // The phone sees the model, never the channel.
    expect(page.steps[0].detail).toBe('SM58')
    expect(JSON.stringify(page.steps)).not.toContain('"channel"')

    const wav = await phone(`/api/mixing/signal/${id}/audio.wav`)
    expect(wav.status).toBe(200)
    expect(wav.headers['content-type']).toBe('audio/wav')
    expect(wav.body.startsWith('RIFF')).toBe(true)

    expect(
      (await phone('/api/mixing/signal/aaaaaaaaaaaaaaaaaaaaaaaa')).status,
    ).toBe(404)
    expect(
      (
        await phone(`/api/mixing/signal/${id}/phone`, {
          state: 'dancing',
          step: 0,
          source: 'signal',
        })
      ).status,
    ).toBe(400)
    expect(
      (await phone('/api/mixing/tools/signal_phone_summary', { sessionId: id }))
        .status,
    ).toBe(401)
  })

  test('a mic far under its twins is an outlier, and the summary says so', async ({
    request,
  }) => {
    const id = await start(request)
    for (const [step, levelDbfs] of [
      [1, -28],
      [2, -29],
      [3, -41],
    ] as const) {
      const checked = await tool(request, 'signal_phone_check', {
        sessionId: id,
        step,
        gainDb: 30,
        simulate: { levelDbfs },
      })
      // A dry run sounds like a phone: the level spreads a little around the one asked for.
      expect(Math.abs(checked.check.level.activeDbfs - levelDbfs)).toBeLessThan(
        4,
      )
    }
    const summary = await tool(request, 'signal_phone_summary', {
      sessionId: id,
    })
    expect(summary.mics).toHaveLength(3)
    const weak = summary.mics.find((mic) => mic.step === 3)
    expect(weak?.deviationDb).toBeLessThan(-10)
    expect(weak).toHaveProperty('outlier')

    await tool(request, 'signal_phone_update', {
      sessionId: id,
      status: 'done',
    })
    const page = (await (await request.get(`/api/mixing/signal/${id}`)).json())
      .data
    expect(page.status).toBe('done')
  })

  test('the page names the mic a misplugged one is heard on, never its channel', async ({
    request,
  }) => {
    const id = await start(request)
    const checked = await tool(request, 'signal_phone_check', {
      sessionId: id,
      step: 1,
      gainDb: 30,
      until: 'once',
      simulate: { levelDbfs: -90, louderOn: { channel: 14, levelDbfs: -25 } },
    })
    // The desk and the agent get the channel...
    expect(JSON.stringify(checked)).toContain('14')
    // ...the public page only the mic's name.
    const page = (await phone(`/api/mixing/signal/${id}`)).json()
    expect(page.message.key).toBe('patching')
    expect(page.message.values).toEqual({ mic: 'Vocal Ion' })
    expect(page.message.text).not.toMatch(/channel \d/i)
    await tool(request, 'signal_phone_update', {
      sessionId: id,
      status: 'cancelled',
    })
  })

  test('ending the page stops a running check at once, closes its stream, and a second check meanwhile gets 409', async ({
    request,
  }) => {
    const id = await start(request)
    const page = async () => (await phone(`/api/mixing/signal/${id}`)).json()
    // The phone's live stream: it ends only when the server closes it.
    const stream = rawRequest(lanBaseUrl(), `/api/mixing/signal/${id}/events`)

    const checking = request.post('/api/mixing/tools/signal_phone_check', {
      data: { sessionId: id, step: 1, seconds: 20, until: 'once' },
      timeout: 60_000,
    })
    await expect.poll(async () => (await page()).message?.key).toBe('goToAtMic')
    for (const state of ['playing', 'at-mic']) {
      const res = await phone(`/api/mixing/signal/${id}/phone`, {
        state,
        step: 0,
        source: 'signal',
      })
      expect(res.status).toBe(200)
    }
    await expect.poll(async () => (await page()).message?.key).toBe('listening')

    const second = await request.post('/api/mixing/tools/signal_phone_check', {
      data: { sessionId: id, step: 2, simulate: { levelDbfs: -30 } },
    })
    expect(second.status()).toBe(409)
    expect(await second.text()).toContain('already running')

    const endedAt = Date.now()
    await tool(request, 'signal_phone_update', {
      sessionId: id,
      status: 'cancelled',
    })
    const res = await checking
    expect(res.status()).toBe(200)
    expect((await res.json()).data.cancelled).toBe(true)
    // At once, not at the end of its 20 s window.
    expect(Date.now() - endedAt).toBeLessThan(3_000)

    const closed = await stream
    expect(closed.status).toBe(200)
    expect(closed.body).toContain('"status":"cancelled"')
    const after = await page()
    expect(after.status).toBe('cancelled')
    expect(after.message?.key).toBe('listening')
    // Nothing was written: the summary has no mic.
    const summary = await tool(request, 'signal_phone_summary', {
      sessionId: id,
    })
    expect(summary.mics).toHaveLength(0)
  })

  test('over MCP, a check waits past the idle timeout for the phone, listens on the channel and writes on the page', async ({
    request,
  }) => {
    const id = await start(request)
    const { url, token } = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data as { url: string; token: string }
    const client = new Client({ name: 'e2e-line-check', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      }),
    )
    try {
      const checking = client.callTool(
        {
          name: 'signal_phone_check',
          arguments: {
            sessionId: id,
            step: 4,
            seconds: 2,
            until: 'once',
            waitSeconds: 30,
          },
        },
        { timeout: 60_000 },
      )
      // Longer than Bun's 10 s idle timeout: the request must stay open.
      await new Promise((resolve) => setTimeout(resolve, 11_000))
      for (const state of ['playing', 'at-mic']) {
        const res = await phone(`/api/mixing/signal/${id}/phone`, {
          state,
          step: 3,
          source: 'signal',
        })
        expect(res.status).toBe(200)
      }
      const result = await checking
      expect(result.isError ?? false).toBe(false)
      const [first] = result.content as { text: string }[]
      const checked = JSON.parse(first?.text ?? 'null') as Data
      expect(checked.listenedFrom).toBe('the "I\'m at the mic" tap')
      // The practice mixer feeds named channels: Tom 1 has signal.
      expect(checked.check.level.activeDbfs).toBeGreaterThan(-60)

      const page = (await phone(`/api/mixing/signal/${id}`)).json()
      expect(page.message?.text).toBeTruthy()
    } finally {
      await client.close()
    }
  })
})
