import { type APIRequestContext, expect, test } from '@playwright/test'

import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * Monitor audio (service/mixing/monitor/stream/): a mix on the console's USB
 * streamed live to listeners over its own socket, encoded once as Opus by
 * the audio process (church-hub-audio monitor.*) and only while someone
 * listens. On the practice mixer, heard through its own sound card.
 */

test.describe.configure({ mode: 'serial' })

interface Listener {
  socket: WebSocket
  texts: Record<string, unknown>[]
  packets: Uint8Array[]
  closed: Promise<void>
}

async function cookieOf(request: APIRequestContext): Promise<string> {
  const { cookies } = await request.storageState()
  return cookies.map((c) => `${c.name}=${c.value}`).join('; ')
}

function listen(baseURL: string, cookie: string, mix: string): Listener {
  const url = `${baseURL.replace(/^http/, 'ws')}/api/mixing/monitor/stream?mix=${mix}`
  // Node's WebSocket (undici) takes headers: the session cookie a browser sends by itself.
  const socket = new WebSocket(url, { headers: { cookie } } as never)
  socket.binaryType = 'arraybuffer'
  const texts: Record<string, unknown>[] = []
  const packets: Uint8Array[] = []
  socket.onmessage = (event) => {
    if (typeof event.data === 'string') texts.push(JSON.parse(event.data))
    else packets.push(new Uint8Array(event.data as ArrayBuffer))
  }
  const closed = new Promise<void>((resolve) => {
    socket.onclose = () => resolve()
  })
  return { socket, texts, packets, closed }
}

async function streams(request: APIRequestContext) {
  const res = await request.get('/api/mixing/monitor')
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as {
    mixes: { mixKey: string; usbChannels: number[] }[]
    streams: { mixKey: string; listeners: number }[]
    virtual: { parts: { mixKey: string; kind: string }[] } | null
  }
}

const tool = (
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
) => request.post(`/api/mixing/tools/${name}`, { data: input })

test.describe('Mixing: Monitor audio (practice mixer and its sound card)', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    await tool(request, 'osc_set_parameter', {
      params: ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
      })),
    })
    const applied = await tool(request, 'monitor_routing_apply', {
      mix: { kind: 'main' },
    })
    expect(applied.status(), await applied.text()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    await request.post('/api/mixing/disconnect')
  })

  test('streams a routed mix as Opus to every listener, only while they listen', async ({
    request,
    baseURL,
  }) => {
    const before = await streams(request)
    expect(before.mixes.find((m) => m.mixKey === 'main')?.usbChannels).toEqual([
      31, 32,
    ])
    expect(before.streams).toEqual([])

    const cookie = await cookieOf(request)
    const first = listen(baseURL as string, cookie, 'main')
    await expect
      .poll(() => first.packets.length, { timeout: 10_000 })
      .toBeGreaterThan(10)
    expect(first.texts[0]).toEqual({
      type: 'start',
      mixKey: 'main',
      label: 'Main L/R',
      sampleRate: 48_000,
      channels: 2,
      frame: 480,
    })
    // Each message is one Opus packet: a CELT fullband TOC byte (config 28-31).
    expect((first.packets[0]?.[0] ?? 0) >> 3).toBeGreaterThanOrEqual(28)

    // A second listener shares the same encoder.
    const second = listen(baseURL as string, cookie, 'main')
    await expect
      .poll(() => second.packets.length, { timeout: 5_000 })
      .toBeGreaterThan(5)
    expect(second.texts[0]).toEqual(first.texts[0])
    expect((await streams(request)).streams).toEqual([
      { mixKey: 'main', listeners: 2 },
    ])

    first.socket.close()
    second.socket.close()
    await Promise.all([first.closed, second.closed])
    await expect.poll(async () => (await streams(request)).streams).toEqual([])
  })

  test('refuses a mix that is not on USB', async ({ request, baseURL }) => {
    const refused = listen(baseURL as string, await cookieOf(request), 'bus-5')
    await refused.closed
    expect(refused.texts).toEqual([
      {
        type: 'error',
        code: 'notOnUsb',
        message: expect.stringContaining("isn't on USB"),
      },
    ])
    expect((await streams(request)).streams).toEqual([])
  })

  test("Church Hub's virtual mixer is heard before it goes anywhere, and only while it runs", async ({
    request,
    baseURL,
  }) => {
    const cookie = await cookieOf(request)
    const off = listen(baseURL as string, cookie, 'broadcast')
    await off.closed
    expect(off.texts).toMatchObject([{ type: 'error', code: 'mixOff' }])

    const on = await tool(request, 'broadcast_enable', { enabled: true })
    expect(on.ok(), await on.text()).toBe(true)
    const heard = listen(baseURL as string, cookie, 'broadcast')
    await expect
      .poll(() => heard.packets.length, { timeout: 10_000 })
      .toBeGreaterThan(10)
    expect(heard.texts[0]).toMatchObject({
      type: 'start',
      mixKey: 'broadcast',
      channels: 2,
    })
    const saved = await (await tool(request, 'broadcast_get', {})).json()
    expect(saved.data.config.output.target).toBe('none')

    await tool(request, 'broadcast_enable', { enabled: false })
    await heard.closed
    expect(heard.texts.at(-1)).toMatchObject({ type: 'error', code: 'mixOff' })
    await expect.poll(async () => (await streams(request)).streams).toEqual([])
  })

  test('one group or one input of the virtual mixer is heard alone; an input only by who runs the mixer', async ({
    request,
    baseURL,
  }) => {
    const { config } = (
      await (await tool(request, 'broadcast_get', {})).json()
    ).data
    const applied = await tool(request, 'broadcast_apply', {
      label: 'One voice',
      config: {
        ...config,
        channels: [{ name: 'Voice', source: 9, follow: 'alwaysOn' }],
      },
    })
    expect(applied.ok(), await applied.text()).toBe(true)
    await tool(request, 'broadcast_enable', { enabled: true })

    const parts = (await streams(request)).virtual?.parts ?? []
    const keyOf = (kind: string) =>
      parts.find((part) => part.kind === kind)?.mixKey as string
    expect(keyOf('channel')).toBe('broadcast:channel:Voice')
    const cookie = await cookieOf(request)
    for (const mix of [keyOf('group'), keyOf('channel')]) {
      const heard = listen(baseURL as string, cookie, encodeURIComponent(mix))
      await expect
        .poll(() => heard.packets.length, { timeout: 10_000, message: mix })
        .toBeGreaterThan(10)
      expect(heard.texts[0]).toMatchObject({ type: 'start', mixKey: mix })
      heard.socket.close()
      await heard.closed
    }

    const gone = listen(baseURL as string, cookie, 'broadcast:channel:Nobody')
    await gone.closed
    expect(gone.texts).toMatchObject([{ type: 'error', code: 'noPart' }])

    const viewer = await createUser(request, ['mixing.view'])
    const token = await loginToken(baseURL as string, viewer)
    const asViewer = (mix: string) =>
      rawRequest(
        baseURL as string,
        `/api/mixing/monitor/stream?mix=${encodeURIComponent(mix)}`,
        { headers: { Cookie: `user_auth=${token}` } },
      )
    expect((await asViewer(keyOf('channel'))).status).toBe(403)
    // Allowed so far: it only isn't a WebSocket.
    expect((await asViewer(keyOf('group'))).status).toBe(400)

    await tool(request, 'broadcast_enable', { enabled: false })
  })
})
