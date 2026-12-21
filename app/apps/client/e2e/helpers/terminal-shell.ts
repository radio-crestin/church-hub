import { type APIRequestContext, expect } from '@playwright/test'

/**
 * A shell terminal (CH-282) for e2e specs: start one, attach a viewer over
 * /ws/terminal with a one-time ticket, type in it and read what it shows.
 */

export type Hello = {
  t: 'hello'
  offset: number
  reset: boolean
  cols: number
  rows: number
  yours: boolean
  canInput: boolean
  running: boolean
}
export type Control = { t: string; [key: string]: unknown }

export async function startShell(
  request: APIRequestContext,
  size = { cols: 100, rows: 30 },
): Promise<string> {
  const res = await request.post('/api/mixing/terminals', {
    data: { agent: 'shell', ...size },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data.id
}

export async function ticket(request: APIRequestContext, id: string) {
  const res = await request.post(`/api/mixing/terminals/${id}/ticket`)
  expect(res.ok()).toBe(true)
  return (await res.json()).data.ticket as string
}

/** A viewer on /ws/terminal: what it was shown, its control messages, and a way to type. */
export async function attach(
  baseURL: string,
  request: APIRequestContext,
  id: string,
  /** Overrides the URL's own values; undefined leaves one out. */
  query: Record<string, string | undefined> = {},
) {
  const values = {
    ticket: await ticket(request, id),
    cols: '100',
    rows: '30',
    ...query,
  }
  const params = new URLSearchParams(
    Object.entries(values).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  )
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

export type Viewer = Awaited<ReturnType<typeof attach>>

/** Waits until the shell answers, so what follows isn't typed before its prompt. */
export async function ready(viewer: Viewer) {
  viewer.type('echo ready-$((40+2))\r')
  await expect
    .poll(() => viewer.output, { timeout: 15_000 })
    .toContain('ready-42')
}
