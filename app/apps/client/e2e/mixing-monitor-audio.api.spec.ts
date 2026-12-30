import { type APIRequestContext, expect, test } from '@playwright/test'
import { WebSocket } from 'ws'

import { asEncryptedLan, LAN_HOST, lanBaseUrl } from './helpers/lan-address'
import { createUser, loginToken } from './helpers/mixing-user'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'
import { trustingAgent } from './helpers/trusted-computer'

/**
 * Listen (service/mixing/monitor/stream/): a mix on the console's USB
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
  // It takes headers: the session cookie a browser sends by itself.
  const socket = new WebSocket(url, {
    headers: { cookie },
    ...(baseURL.startsWith('https:') && { agent: trustingAgent(baseURL) }),
  })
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

test.describe('Mixing: Listen (practice mixer and its sound card)', () => {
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
    await tool(request, 'broadcast_enable', { enabled: false })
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
    await expect.poll(() => first.packets.length).toBeGreaterThan(10)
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
    await expect.poll(() => second.packets.length).toBeGreaterThan(5)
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

  test("another device's socket may sign in by `?token=`, on this route alone, with mixing.view", async ({
    request,
    baseURL,
  }) => {
    const stream = '/api/mixing/monitor/stream?mix=main'
    /** As a device elsewhere, with nothing but the token in the address. */
    const statusOf = async (path: string) =>
      (await rawRequest(lanBaseUrl(), path)).status
    const listener = await createUser(request, ['mixing.view'])
    const outsider = await createUser(request, ['songs.view'])
    try {
      const token = await loginToken(baseURL as string, listener)
      // Let in: all it lacks is the WebSocket itself.
      expect(await statusOf(`${stream}&token=${token}`)).toBe(400)
      expect(await statusOf(`/api/mixing/monitor?token=${token}`)).toBe(401)

      expect(await statusOf(stream)).toBe(401)
      expect(await statusOf(`${stream}&token=not-a-token`)).toBe(401)
      const other = await loginToken(baseURL as string, outsider)
      expect(await statusOf(`${stream}&token=${other}`)).toBe(403)

      await request.put(`/api/users/${listener}`, {
        data: { isActive: false },
      })
      expect(await statusOf(`${stream}&token=${token}`)).toBe(401)
    } finally {
      await request.delete(`/api/users/${listener}`)
      await request.delete(`/api/users/${outsider}`)
    }
  })

  test('a listener whose access is taken away is told and hears no more; the others go on', async ({
    request,
    baseURL,
  }) => {
    // Another device's program, over https; by its number, which needs no look-up.
    const elsewhere = (await asEncryptedLan(lanBaseUrl())).replace(
      LAN_HOST,
      '127.0.0.1',
    )
    const listenAs = async (userId: number) => {
      const token = await loginToken(baseURL as string, userId)
      const listener = listen(elsewhere, '', `main&token=${token}`)
      await expect
        .poll(() => listener.packets.length, { timeout: 10_000 })
        .toBeGreaterThan(5)
      return listener
    }
    const cutOff = async (listener: Listener) => {
      await listener.closed
      expect(listener.texts.at(-1)).toMatchObject({
        type: 'error',
        code: 'refused',
      })
    }
    const ids = [
      await createUser(request, ['mixing.view']),
      await createUser(request, ['mixing.view']),
    ] as const
    const stays = listen(baseURL as string, await cookieOf(request), 'main')
    try {
      const [demoted, deleted] = [
        await listenAs(ids[0]),
        await listenAs(ids[1]),
      ]
      const taken = await request.put(`/api/users/${ids[0]}/permissions`, {
        data: { permissions: ['songs.view'] },
      })
      expect(taken.status(), await taken.text()).toBe(200)
      await cutOff(demoted)
      expect(deleted.socket.readyState).toBe(WebSocket.OPEN)

      await request.delete(`/api/users/${ids[1]}`)
      await cutOff(deleted)

      const heard = stays.packets.length
      await expect
        .poll(() => stays.packets.length, { timeout: 5_000 })
        .toBeGreaterThan(heard + 50)
      expect((await streams(request)).streams).toEqual([
        { mixKey: 'main', listeners: 1 },
      ])
    } finally {
      stays.socket.close()
      await stays.closed
      for (const id of ids) await request.delete(`/api/users/${id}`)
    }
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
    const { config } = (await (await tool(request, 'broadcast_get', {})).json())
      .data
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
        .poll(() => heard.packets.length, { message: mix })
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

    // Taken off the mixer while they hear one input, they hear no more of it.
    const operator = await createUser(request, [
      'mixing.view',
      'mixing.control',
    ])
    const alone = listen(
      baseURL as string,
      `user_auth=${await loginToken(baseURL as string, operator)}`,
      encodeURIComponent(keyOf('channel')),
    )
    await expect.poll(() => alone.packets.length).toBeGreaterThan(5)
    await request.put(`/api/users/${operator}/permissions`, {
      data: { permissions: ['mixing.view'] },
    })
    await alone.closed
    expect(alone.texts.at(-1)).toMatchObject({ type: 'error', code: 'refused' })

    // The virtual mixer isn't the console's: disconnecting that one ends its own mixes only.
    const ofConsole = listen(baseURL as string, cookie, 'main')
    await expect.poll(() => ofConsole.packets.length).toBeGreaterThan(5)
    const staying = listen(
      baseURL as string,
      cookie,
      encodeURIComponent(keyOf('group')),
    )
    await expect.poll(() => staying.packets.length).toBeGreaterThan(5)
    await request.post('/api/mixing/disconnect')
    await ofConsole.closed
    expect(ofConsole.texts.at(-1)).toMatchObject({ code: 'consoleChanged' })
    expect(staying.socket.readyState).toBe(WebSocket.OPEN)
    expect(staying.texts).toHaveLength(1)
    staying.socket.close()
    await staying.closed

    for (const id of [viewer, operator])
      await request.delete(`/api/users/${id}`)
    await tool(request, 'broadcast_enable', { enabled: false })
  })
})
