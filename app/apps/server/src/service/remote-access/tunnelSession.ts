import { countWaiting } from './countWaiting'
import { createUnframer, framed, sendFramed } from './framing'
import type { ComputerMessage, PhoneMessage } from './tunnelProtocol'
import { log } from '../../utils/fileLogger'
import { createLogger } from '../../utils/logger'

const logger = {
  warn: (msg: string, data?: unknown) =>
    log('remote-access', 'warn', msg, data),
}

/** DEBUG=true: how long each tunneled request took here. */
const timing = createLogger('timing:tunnel')

/**
 * The largest body sent whole, as base64 JSON, to a phone app from before
 * responses came in parts (tunnelProtocol's `stream`): it is told a bigger
 * file (a long video) is unavailable (413).
 */
export const TUNNEL_MAX_BODY_BYTES = 64 * 1024 * 1024

/** A response up to this size goes whole: parts would only add messages. */
const STREAM_FROM_BYTES = 64 * 1024

/** Raw bytes of one `http-data`: as text it fits one data channel message. */
const DATA_BYTES = 8_700

/**
 * The most that waits on the link for one live page (as a socket of this
 * server's own: WEBSOCKET_BACKPRESSURE_LIMIT). Whoever sends to it holds back
 * far below (websocket/waitingBytes); past this it is closed, so it opens
 * again on what is true then, rather than miss a part unsaid.
 */
const MAX_PAGE_WAITING_BYTES = 4 * 1024 * 1024

/** Headers the tunnel sets itself, never the phone's. */
const DROPPED_HEADERS = new Set(['host', 'connection', 'content-length'])

/** The part of a WebSocket a tunnel session uses. */
export interface TunnelSocket {
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  send(data: string): void
  close(): void
}

/** Where a tunnel session replays what comes in. */
export interface TunnelTarget {
  /** The server's origin: requests only ever reach it. */
  origin: string
  fetch(url: URL, init: RequestInit): Promise<Response>
  openSocket(url: URL, link: LinkShare): TunnelSocket
}

/** One live page's part of the link, for whoever sends to it. */
export interface LinkShare {
  /** How much of what it was sent its device hasn't taken, in bytes. */
  waiting(): number
  drained: TunnelLink['drained']
}

/** The way back to the device: it takes text in order, and knows what waits. */
export interface TunnelLink {
  send(text: string): void
  /** All that was sent so far, and how much of it has left, in bytes. */
  said(): number
  left(): number
  /**
   * Resolves once little waits: a large body waits for it between messages,
   * so whatever else is said (a slide, a click) goes between them rather than
   * after a whole video.
   */
  drained(): Promise<void>
}

/** A page of the same browser: it takes all at once, nothing waits. */
export const pageLink = (send: (text: string) => void): TunnelLink => ({
  send,
  said: () => 0,
  left: () => 0,
  drained: async () => {},
})

const toBase64 = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

const fromBase64 = (base64: string) =>
  Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))

/**
 * One tunnel's session: replays its HTTP requests and WebSockets on a
 * server. On the PC, a phone's WebRTC tunnel on the remote-access listener
 * (requests from elsewhere, never this machine: remoteAccessTarget); in a
 * browser, the page's requests on the server running in its worker.
 */
export function createTunnelSession(link: TunnelLink, target: TunnelTarget) {
  const { origin } = target
  const { drained } = link
  /** Requests under way, to stop when the phone cancels or goes. */
  const requests = new Map<number, AbortController>()
  /** Uploads arriving in parts. */
  const uploads = new Map<number, ReadableStreamDefaultController<Uint8Array>>()
  const sockets = new Map<number, TunnelSocket>()
  const send = (message: ComputerMessage) => sendFramed(link.send, message)

  /** The URL on this server, or null for anything that would leave it. */
  const toServerUrl = (path: string) => {
    if (!path.startsWith('/') || path.startsWith('//')) return null
    const url = new URL(path, origin)
    return url.origin === origin ? url : null
  }

  /** Large whole answers go one after the other: a phone holds only so many. */
  let wholeAnswers = Promise.resolve()
  const sendWhole = (message: ComputerMessage & { body: string }) => {
    if (message.body.length <= STREAM_FROM_BYTES) return send(message)
    wholeAnswers = wholeAnswers.then(async () => {
      for (const text of framed(message)) {
        await drained()
        link.send(text)
      }
    })
  }

  /** Sends a response in parts, as fast as the channel takes them. */
  const sendInParts = async (
    id: number,
    response: Response,
    headers: Array<[string, string]>,
    { signal }: AbortController,
  ) => {
    send({ type: 'http-head', id, status: response.status, headers })
    const reader = response.body?.getReader()
    try {
      for (;;) {
        const read = await reader?.read()
        if (!read || read.done) break
        for (let at = 0; at < read.value.length; at += DATA_BYTES) {
          await drained()
          if (signal.aborted) return
          const part = read.value.subarray(at, at + DATA_BYTES)
          send({ type: 'http-data', id, data: toBase64(part) })
        }
      }
      send({ type: 'http-end', id })
    } catch (error) {
      if (signal.aborted) return
      logger.warn('Tunneled response broke off', { error: String(error) })
      send({ type: 'http-end', id, failed: true })
    } finally {
      await reader?.cancel().catch(() => {})
    }
  }

  /** The request's body: whole, or as its parts arrive. */
  const bodyOf = (message: Extract<PhoneMessage, { type: 'http' }>) => {
    if (!message.bodyFollows) {
      return message.body ? fromBase64(message.body) : undefined
    }
    return new ReadableStream<Uint8Array>({
      start: (controller) => void uploads.set(message.id, controller),
      cancel: () => void uploads.delete(message.id),
    })
  }

  const forwardHttp = async (
    message: Extract<PhoneMessage, { type: 'http' }>,
    abort: AbortController,
  ) => {
    const url = toServerUrl(message.path)
    if (!url) {
      send({ type: 'http', id: message.id, status: 400, headers: [], body: '' })
      return
    }
    const headers = message.headers.filter(
      ([name]) => !DROPPED_HEADERS.has(name.toLowerCase()),
    )
    const start = performance.now()
    const response = await target.fetch(url, {
      method: message.method,
      headers,
      body: bodyOf(message),
      redirect: 'manual',
      signal: abort.signal,
    })
    const responseHeaders: Array<[string, string]> = []
    response.headers.forEach((value, name) =>
      responseHeaders.push([name, value]),
    )
    // Unknown (NaN): it may never end (a page's live events), so in parts too.
    const length = Number(response.headers.get('Content-Length') ?? Number.NaN)
    if (message.stream && response.body && !(length <= STREAM_FROM_BYTES)) {
      await sendInParts(message.id, response, responseHeaders, abort)
    } else if (!message.stream && length > TUNNEL_MAX_BODY_BYTES) {
      await response.body?.cancel()
      send({ type: 'http', id: message.id, status: 413, headers: [], body: '' })
      return
    } else {
      sendWhole({
        type: 'http',
        id: message.id,
        status: response.status,
        headers: responseHeaders,
        body: toBase64(new Uint8Array(await response.arrayBuffer())),
      })
    }
    timing.debug(
      `${message.method} ${url.pathname} ${response.status} in ${Math.round(performance.now() - start)} ms`,
    )
  }

  const answerHttp = async (
    message: Extract<PhoneMessage, { type: 'http' }>,
  ) => {
    const abort = new AbortController()
    requests.set(message.id, abort)
    try {
      await forwardHttp(message, abort)
    } catch (error) {
      if (abort.signal.aborted) return
      logger.warn('Tunneled request failed', { error: String(error) })
      send({ type: 'http', id: message.id, status: 502, headers: [], body: '' })
    } finally {
      uploads.delete(message.id)
      requests.delete(message.id)
    }
  }

  const openSocket = (id: number, path: string) => {
    const url = toServerUrl(path)
    if (!url) {
      send({ type: 'ws-close', id })
      return
    }
    url.protocol = 'ws:'
    const count = countWaiting(link)
    const socket = target.openSocket(url, { waiting: count.waiting, drained })
    sockets.set(id, socket)
    socket.onopen = () => send({ type: 'ws-open', id })
    const pass = (data: unknown) => {
      if (typeof data === 'string') {
        send({ type: 'ws-message', id, data })
      } else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
        const bytes =
          data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        send({ type: 'ws-message', id, data: toBase64(bytes), binary: true })
      }
    }
    socket.onmessage = ({ data }) => {
      if (count.waiting() <= MAX_PAGE_WAITING_BYTES) {
        count.counted(() => pass(data))
        return
      }
      logger.warn('A live page is too far behind: closed', {
        path: url.pathname,
      })
      socket.onmessage = null
      socket.close()
    }
    socket.onclose = () => {
      sockets.delete(id)
      send({ type: 'ws-close', id })
    }
  }

  let saidHello = false
  const receive = createUnframer((raw) => {
    if (!saidHello) send({ type: 'hello', takesBodyParts: true })
    saidHello = true
    const message = raw as PhoneMessage
    switch (message.type) {
      case 'http':
        void answerHttp(message)
        break
      case 'http-body':
        uploads.get(message.id)?.enqueue(fromBase64(message.data))
        break
      case 'http-body-end':
        uploads.get(message.id)?.close()
        uploads.delete(message.id)
        break
      case 'http-cancel':
        uploads.get(message.id)?.error(new Error('The upload was stopped'))
        uploads.delete(message.id)
        requests.get(message.id)?.abort()
        break
      case 'ws-open':
        openSocket(message.id, message.path)
        break
      case 'ws-send':
        sockets.get(message.id)?.send(message.data)
        break
      case 'ws-close':
        sockets.get(message.id)?.close()
        break
    }
  })

  return {
    receive,
    close: () => {
      for (const request of requests.values()) request.abort()
      for (const socket of sockets.values()) socket.close()
      sockets.clear()
    },
  }
}
