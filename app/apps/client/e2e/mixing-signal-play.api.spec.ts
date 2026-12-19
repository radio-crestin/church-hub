import { readFileSync } from 'node:fs'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { startFakeObsSync } from './helpers/fake-obs-sync'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * signal_play on the practice mixer: a test signal into channels through their USB returns, never above its peak
 * ceiling, stopping by itself, and never during a service or a recording.
 */
test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function refused(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<{ status: number; error: string; key?: string }> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  const body = await res.json()
  return { status: res.status(), error: body.error, key: body.data?.text?.key }
}

async function pendingCount(request: APIRequestContext): Promise<number> {
  const { consoleId } = await tool<{ consoleId: string }>(
    request,
    'usb_routing_get',
  )
  const { pending } = await tool<{ pending: { consoleId: string }[] }>(
    request,
    'usb_routing_pending',
  )
  return pending.filter((p) => p.consoleId === consoleId).length
}

/** The loudest sample of a 16-bit mono WAV, in dBFS. */
function peakDbfs(file: string): number {
  const wav = readFileSync(file)
  let peak = 0
  for (let i = 44; i + 1 < wav.length; i += 2)
    peak = Math.max(peak, Math.abs(wav.readInt16LE(i)))
  return 20 * Math.log10(peak / 0x7fff)
}

interface Playing {
  id: string
  status: string
  channels: number[]
  loop: { startMs: number; endMs: number } | null
  tracks: { channel: number; file: string }[]
  signal: string
  stopsAt: string
}

test.describe('Mixing: test signals into channels', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/playback_stop', { data: {} })
    await request.post('/api/mixing/disconnect')
  })

  test('plays pink noise into two channels, looping, and puts them back on stop', async ({
    request,
  }) => {
    const playing = await tool<Playing>(request, 'signal_play', {
      channels: [2, 3, 3],
      signal: { kind: 'pink-noise', seconds: 2 },
      peakDbfs: -6,
    })
    expect(playing.status).toBe('playing')
    expect(playing.signal).toContain('pink noise')
    expect(playing.tracks.map((t) => t.channel)).toEqual([2, 3])
    expect(playing.loop).toEqual({ startMs: 0, endMs: 2000 })
    expect(Date.parse(playing.stopsAt) - Date.now()).toBeGreaterThan(100_000)
    expect(peakDbfs(playing.tracks[0]!.file)).toBeCloseTo(-6, 0)
    expect(await pendingCount(request)).toBe(1)

    const stopped = await tool<{ status: string; restoreError?: unknown }>(
      request,
      'playback_stop',
    )
    expect(stopped.status).toBe('stopped')
    expect(stopped.restoreError).toBeUndefined()
    expect(await pendingCount(request)).toBe(0)
  })

  test('never peaks above -6 dBFS and needs a signal or a file', async ({
    request,
  }) => {
    const loud = await refused(request, 'signal_play', {
      channels: [2],
      signal: { kind: 'tone' },
      peakDbfs: -3,
    })
    expect(loud.status).toBe(400)
    const neither = await refused(request, 'signal_play', { channels: [2] })
    expect(neither.status).toBe(400)
    expect(neither.error).toContain('either a signal or a file')
  })

  test('stops by itself and switches the channels back', async ({
    request,
  }) => {
    await tool<Playing>(request, 'signal_play', {
      channels: [4],
      signal: { kind: 'tone', hz: 1000, seconds: 1 },
      stopAfterSeconds: 1,
    })
    expect(await pendingCount(request)).toBe(1)
    // A stopped playback is no playback.
    await expect
      .poll(
        async () =>
          (
            await tool<{ playback: { status: string } | null }>(
              request,
              'playback_status',
            )
          ).playback,
        { timeout: 10_000 },
      )
      .toBeNull()
    expect(await pendingCount(request)).toBe(0)
  })

  test('never plays into a running recording, which keeps its routing', async ({
    request,
  }) => {
    const started = await tool<{ status: string; recording: { id: string } }>(
      request,
      'recording_start',
      { name: 'Service', routing: 'apply' },
    )
    expect(started.status).toBe('recording')
    try {
      const busy = await refused(request, 'signal_play', {
        channels: [2],
        signal: { kind: 'pink-noise' },
      })
      expect(busy.status).toBe(409)
      expect(busy.key).toBe('busy.recording')
      expect(await pendingCount(request)).toBe(1)
    } finally {
      await tool(request, 'recording_stop')
      await tool(request, 'recording_delete', {
        recordingId: started.recording.id,
      })
    }
  })

  test('is refused while a service is live, with no override', async ({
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
      const live = await refused(request, 'signal_play', {
        channels: [2],
        signal: { kind: 'pink-noise' },
      })
      expect(live.status).toBe(409)
      expect(live.error).toContain('OBS is live')
      expect(live.error).not.toContain('allowWhileLive')
      expect(await pendingCount(request)).toBe(0)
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
