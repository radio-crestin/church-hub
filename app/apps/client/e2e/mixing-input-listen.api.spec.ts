import { type APIRequestContext, expect, test } from '@playwright/test'

import { cancelRunningChecks } from './helpers/cancel-running-checks'
import { startFakeObsSync } from './helpers/fake-obs-sync'
import { lanBaseUrl } from './helpers/lan-address'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * input_listen on the practice mixer: the input meters judged per channel, targets checked for patching and
 * references only compared, a window started by a tap on the phone page, and never refused during a service (it
 * writes nothing to the console).
 */
test.describe.configure({ mode: 'serial' })

interface Check {
  channel: number
  role?: 'reference'
  verdict: string
  level: { peakDbfs: number; activeDbfs: number; noiseFloorDbfs?: number }
  advice: string
  note?: string
}

interface Listened {
  checks: Check[]
  target?: number[]
  reference?: number[]
  patching?: string
  tappedAtMs?: number
  startedAfterTapMs?: number
  cancelled?: string
}

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, {
    data,
    timeout: 60_000,
  })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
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
  return { status: res.status, json: () => JSON.parse(res.body).data }
}

async function startPage(request: APIRequestContext): Promise<string> {
  const started = await tool<{ sessionId: string }>(
    request,
    'signal_phone_start',
    {
      title: 'Drum check',
      signal: { kind: 'pink-noise' },
      steps: [{ label: 'Kick', channel: 1 }],
    },
  )
  return started.sessionId
}

test.describe('Mixing: listening to the inputs', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await cancelRunningChecks(request)
    await request.post('/api/mixing/disconnect')
  })

  test('one channel is its own target; with several and no target, none is checked for patching', async ({
    request,
  }) => {
    const one = await tool<Listened>(request, 'input_listen', {
      channels: [1],
      seconds: 1,
    })
    expect(one.target).toEqual([1])
    expect(one.checks).toHaveLength(1)
    expect(one.checks[0]?.role).toBeUndefined()
    expect(one.checks[0]?.verdict).toMatch(
      /^(no-signal|too-low|low|ok|hot|clipping|unsteady)$/,
    )
    // A performer or the USB signal: the gain is what to move, never "the phone".
    expect(one.checks[0]?.advice).not.toContain('phone')

    const several = await tool<Listened>(request, 'input_listen', {
      channels: [1, 13],
      seconds: 1,
    })
    expect(several.patching).toContain('No target given')
    expect(several.checks.map((c) => c.role)).toEqual([
      'reference',
      'reference',
    ])
    for (const check of several.checks)
      expect(check.advice).toContain('Listed for comparison only')
  })

  test('a target is judged and checked for patching, a reference only compared', async ({
    request,
  }) => {
    const listened = await tool<Listened>(request, 'input_listen', {
      channels: [13, 1],
      target: [13],
      reference: [1],
      seconds: 1,
      source: 'phone',
    })
    expect(listened.target).toEqual([13])
    expect(listened.reference).toEqual([1])
    expect(listened.patching).toBeUndefined()
    const byChannel = new Map(listened.checks.map((c) => [c.channel, c]))
    expect(byChannel.get(13)?.role).toBeUndefined()
    expect(byChannel.get(1)?.role).toBe('reference')
    expect(listened).toHaveProperty('phoneSpeaker')
  })

  test('listens from the tap on the phone page, after its countdown', async ({
    request,
  }) => {
    const id = await startPage(request)
    const listening = request.post('/api/mixing/tools/input_listen', {
      data: {
        channels: [1],
        seconds: 1,
        startOn: {
          sessionId: id,
          prompt: 'Hit the kick steadily for a second after tapping Start',
          countdownS: 1,
        },
      },
      timeout: 60_000,
    })
    await expect
      .poll(async () => (await phone(`/api/mixing/signal/${id}`)).json().prompt)
      .toEqual({
        text: 'Hit the kick steadily for a second after tapping Start',
        countdownS: 1,
        seconds: 1,
      })
    const tappedAt = Date.now()
    const tapped = await phone(`/api/mixing/signal/${id}/phone`, {
      state: 'tapped',
      step: 0,
      source: 'signal',
    })
    expect(tapped.status).toBe(200)

    const res = await listening
    expect(res.status(), await res.text()).toBe(200)
    const listened = (await res.json()).data as Listened
    expect(Date.now() - tappedAt).toBeGreaterThanOrEqual(2000)
    expect(listened.tappedAtMs).toBeGreaterThanOrEqual(tappedAt - 1000)
    expect(listened.startedAfterTapMs).toBe(0)
    expect(listened.checks).toHaveLength(1)

    const page = (await phone(`/api/mixing/signal/${id}`)).json()
    expect(page.prompt).toBeNull()
    expect(page.message).toMatchObject({ key: 'listenDone', tone: 'ok' })
  })

  test('a Skip on the phone ends it with nothing judged', async ({
    request,
  }) => {
    const id = await startPage(request)
    const listening = request.post('/api/mixing/tools/input_listen', {
      data: {
        channels: [1],
        startOn: { sessionId: id, prompt: 'Play a few notes' },
      },
      timeout: 60_000,
    })
    await expect
      .poll(async () => (await phone(`/api/mixing/signal/${id}`)).json().prompt)
      .not.toBeNull()
    await phone(`/api/mixing/signal/${id}/phone`, {
      state: 'skipped',
      step: 0,
      source: 'signal',
    })
    const listened = (await (await listening).json()).data as Listened
    expect(listened).toEqual({ cancelled: 'The user tapped Skip.' })
    const page = (await phone(`/api/mixing/signal/${id}`)).json()
    expect(page.prompt).toBeNull()
    expect(page.message?.key).toBe('listenSkipped')
  })

  test('is never refused during a service: it only listens', async ({
    request,
  }) => {
    const obs = await startFakeObsSync()
    const savedObs = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data as { host: string; port: number }
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: false },
    })
    try {
      await tool(request, 'obs_connect', {
        host: '127.0.0.1',
        port: obs.port,
        password: '',
      })
      obs.setStreaming(true)
      const listened = await tool<Listened>(request, 'input_listen', {
        channels: [1],
        seconds: 1,
      })
      expect(listened.checks).toHaveLength(1)
    } finally {
      obs.setStreaming(false)
      await request.post('/api/livestream/obs/disconnect')
      await obs.close()
      await request.put('/api/livestream/obs/config', {
        data: { host: savedObs.host, port: savedObs.port },
      })
      await request.put('/api/livestream/obs/scene-automation', {
        data: { enabled: true },
      })
    }
  })
})
