import { randomBytes } from 'node:crypto'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'

/**
 * Terminals (CH-282): a shell in a PTY in the sidecar, watched over
 * /ws/terminal with a one-time ticket issued behind the terminal
 * permissions. It keeps running with nobody attached, a viewer that comes
 * back gets its scrollback, every viewer sees the same output, and a device
 * that isn't paired gets neither the list nor a socket.
 */

type Hello = {
  t: 'hello'
  offset: number
  reset: boolean
  cols: number
  rows: number
  yours: boolean
  canInput: boolean
  running: boolean
}
type Control = { t: string; [key: string]: unknown }

async function startShell(
  request: APIRequestContext,
  size = { cols: 100, rows: 30 },
): Promise<string> {
  const res = await request.post('/api/mixing/terminals', {
    data: { agent: 'shell', ...size },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data.id
}

async function ticket(request: APIRequestContext, id: string) {
  const res = await request.post(`/api/mixing/terminals/${id}/ticket`)
  expect(res.ok()).toBe(true)
  return (await res.json()).data.ticket as string
}

/** A viewer on /ws/terminal: what it was shown, its control messages, and a way to type. */
async function attach(
  baseURL: string,
  request: APIRequestContext,
  id: string,
  query: Record<string, string> = {},
) {
  const params = new URLSearchParams({
    ticket: await ticket(request, id),
    cols: '100',
    rows: '30',
    ...query,
  })
  const socket = new WebSocket(
    `${baseURL.replace(/^http/, 'ws')}/ws/terminal?${params}`,
  )
  socket.binaryType = 'arraybuffer'
  const decoder = new TextDecoder()
  const viewer = {
    socket,
    output: '',
    bytes: 0,
    controls: [] as Control[],
    hello: null as Hello | null,
    type: (data: string) => socket.send(JSON.stringify({ t: 'input', data })),
    send: (message: Control) => socket.send(JSON.stringify(message)),
    closed: new Promise<void>((resolve) => {
      socket.addEventListener('close', () => resolve())
    }),
  }
  socket.onmessage = (event) => {
    if (typeof event.data === 'string') {
      const message = JSON.parse(event.data) as Control
      if (message.t === 'hello') viewer.hello = message as unknown as Hello
      viewer.controls.push(message)
    } else {
      viewer.bytes += event.data.byteLength
      viewer.output += decoder.decode(new Uint8Array(event.data), {
        stream: true,
      })
    }
  }
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The terminal socket did not open'))
  })
  await expect.poll(() => viewer.hello).not.toBeNull()
  return viewer
}

async function viewersOf(request: APIRequestContext, id: string) {
  const list = (await (await request.get('/api/mixing/terminals')).json()).data
    .terminals as { id: string; viewers: number }[]
  return list.find((terminal) => terminal.id === id)?.viewers
}

type Viewer = Awaited<ReturnType<typeof attach>>

/** Waits until the shell answers, so what follows isn't typed before its prompt. */
async function ready(viewer: Viewer) {
  viewer.type('echo ready-$((40+2))\r')
  await expect
    .poll(() => viewer.output, { timeout: 15_000 })
    .toContain('ready-42')
}

test.describe('Mixing terminals', () => {
  const started: string[] = []

  test.afterEach(async ({ request }) => {
    for (const id of started.splice(0)) {
      await request.delete(`/api/mixing/terminals/${id}`)
    }
  })

  test('a shell runs a command and its output comes back', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const list = (await (await request.get('/api/mixing/terminals')).json())
      .data
    expect(list.canRun).toBe(true)
    expect(list.terminals).toContainEqual(
      expect.objectContaining({ id, agent: 'shell', running: true }),
    )

    const viewer = await attach(baseURL as string, request, id)
    expect(viewer.hello).toMatchObject({ canInput: true, yours: true })
    await ready(viewer)
    viewer.type('echo church-$((6*7))-hub\r')
    await expect.poll(() => viewer.output).toContain('church-42-hub')
    viewer.socket.close()
  })

  test('it keeps running with nobody attached, and a viewer that comes back gets the scrollback', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const first = await attach(baseURL as string, request, id)
    await ready(first)
    first.type('sleep 1; echo later-$((5*5))\r')
    first.socket.close()
    await first.closed

    // Printed while nobody watched.
    await expect.poll(() => viewersOf(request, id)).toBe(0)
    await new Promise((resolve) => setTimeout(resolve, 2000))

    const again = await attach(baseURL as string, request, id)
    await expect.poll(() => again.output).toContain('ready-42')
    await expect.poll(() => again.output).toContain('later-25')

    // Resuming from where it left off sends only what came after.
    const resumed = await attach(baseURL as string, request, id, {
      from: String((again.hello?.offset ?? 0) + again.bytes),
    })
    expect(resumed.hello?.reset).toBe(false)
    expect(resumed.output).not.toContain('ready-42')
    again.socket.close()
    resumed.socket.close()
  })

  test('a resize reaches the program', async ({ request, baseURL }) => {
    const id = await startShell(request, { cols: 80, rows: 24 })
    started.push(id)
    const viewer = await attach(baseURL as string, request, id, {
      cols: '80',
      rows: '24',
    })
    await ready(viewer)
    viewer.send({ t: 'resize', cols: 50, rows: 10 })
    await expect
      .poll(() => viewer.controls.some((c) => c.t === 'size' && c.cols === 50))
      .toBe(true)
    viewer.type('stty size\r')
    await expect.poll(() => viewer.output).toContain('10 50')
    viewer.socket.close()
  })

  test('a second viewer sees the same output and types into the same shell', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const one = await attach(baseURL as string, request, id)
    const two = await attach(baseURL as string, request, id)
    await ready(one)
    one.type('echo seen-by-$((1+1))\r')
    await expect.poll(() => one.output).toContain('seen-by-2')
    await expect.poll(() => two.output).toContain('seen-by-2')

    two.type('echo typed-on-$((3-1))\r')
    await expect.poll(() => one.output).toContain('typed-on-2')

    expect(await viewersOf(request, id)).toBe(2)
    one.socket.close()
    two.socket.close()
  })

  test('closing a terminal ends it for everyone watching', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    const viewer = await attach(baseURL as string, request, id)
    await ready(viewer)

    const res = await request.delete(`/api/mixing/terminals/${id}`)
    expect(res.status()).toBe(204)
    await expect
      .poll(() => viewer.controls.some((c) => c.t === 'closed'))
      .toBe(true)
    await viewer.closed
    const list = (await (await request.get('/api/mixing/terminals')).json())
      .data.terminals as { id: string }[]
    expect(list.map((t) => t.id)).not.toContain(id)
    expect(
      (await request.post(`/api/mixing/terminals/${id}/ticket`)).status(),
    ).toBe(404)
  })

  test('a device that is not paired gets neither the terminals nor a socket', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)

    for (const [method, path] of [
      ['GET', '/api/mixing/terminals'],
      ['POST', `/api/mixing/terminals/${id}/ticket`],
      ['POST', '/api/mixing/terminals'],
      ['DELETE', `/api/mixing/terminals/${id}`],
    ]) {
      const res = await rawRequest(lanBaseUrl(), path as string, {
        method,
        headers: { 'content-type': 'application/json' },
        body: method === 'POST' ? '{"agent":"shell"}' : undefined,
      })
      expect(res.status, `${method} ${path}`).toBe(401)
    }

    // No ticket, a made-up one, or one used twice: refused before the upgrade.
    const ws = (query: string) =>
      rawRequest(baseURL as string, `/ws/terminal?${query}`, {
        headers: {
          connection: 'Upgrade',
          upgrade: 'websocket',
          'sec-websocket-version': '13',
          'sec-websocket-key': randomBytes(16).toString('base64'),
        },
      })
    expect((await ws('')).status).toBe(403)
    expect((await ws('ticket=made-up')).status).toBe(403)
    const once = await ticket(request, id)
    const first = new WebSocket(
      `${(baseURL as string).replace(/^http/, 'ws')}/ws/terminal?ticket=${once}`,
    )
    await new Promise<void>((resolve, reject) => {
      first.onopen = () => resolve()
      first.onerror = () => reject(new Error('A good ticket was refused'))
    })
    first.close()
    expect((await ws(`ticket=${once}`)).status).toBe(403)

    // Still running, untouched.
    const list = (await (await request.get('/api/mixing/terminals')).json())
      .data.terminals as { id: string; running: boolean }[]
    expect(list.find((t) => t.id === id)?.running).toBe(true)
  })
})
