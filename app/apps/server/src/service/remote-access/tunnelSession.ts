import { createUnframer, framed, sendFramed } from './framing'
import { createPageOutbox, type LinkShare, type PageOutbox } from './pageOutbox'
import type { ComputerMessage, PhoneMessage } from './tunnelProtocol'
import { createTurns } from './turns'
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
 * The most that waits for one live page. Whoever sends to it holds back
 * below (websocket/waitingBytes); past this it is closed, so it opens again
 * on what is true then, rather than miss a part unsaid.
 */
const MAX_PAGE_WAITING = 16 * 1024 * 1024

/**
 * Requests to read under way at once for one device (a browser asks a
 * computer six at a time); the next ones wait their turn, unasked. What
 * changes something, a click, never waits.
 */
const MAX_READS = 24
/** Requests of one device that may wait: far past what a page asks. */
const MAX_REQUESTS = 1000
/**
 * Live pages open at once over one link. Fewer than the messages the other
 * end puts together from pieces at once (framing's MAX_PENDING), as each may
 * be half way through one.
 */
const MAX_PAGES = 30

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

/** The way back to the device: it takes text in order, whatever waits. */
export interface TunnelLink {
  send(text: string): void
  /**
   * Whether little waits. A large body and the live pages ask before each
   * piece, so whatever else is said (a click's answer) goes between them
   * rather than after a whole video.
   */
  hasRoom(): boolean
  /** Resolves once it has room, or is closed. */
  room(): Promise<void>
}

/** A page of the same browser: it takes all at once, nothing waits. */
export const pageLink = (send: (text: string) => void): TunnelLink => ({
  send,
  hasRoom: () => true,
  room: async () => {},
})

/** The engine's own where it has it, as Bun does: by hand, 2.6 MB held the server for 150 ms. */
const toBase64 = (bytes: Uint8Array & { toBase64?: () => string }) => {
  if (bytes.toBase64) return bytes.toBase64()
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
  /** Requests under way, to stop when the phone cancels or goes. */
  const requests = new Map<number, AbortController>()
  const reads = createTurns(MAX_READS)
  /** Uploads arriving in parts. */
  const uploads = new Map<number, ReadableStreamDefaultController<Uint8Array>>()
  const sockets = new Map<number, TunnelSocket>()
  const outboxes = new Map<number, PageOutbox>()
  const send = (message: ComputerMessage) => sendFramed(link.send, message)

  /** The URL on this server, or null for anything that would leave it. */
  const toServerUrl = (path: string) => {
    if (!path.startsWith('/') || path.startsWith('//')) return null
    const url = new URL(path, origin)
    return url.origin === origin ? url : null
  }

  const wholeAnswer = async (
    id: number,
    response: Response,
    headers: Array<[string, string]>,
  ): Promise<ComputerMessage> => ({
    type: 'http',
    id,
    status: response.status,
    headers,
    body: toBase64(new Uint8Array(await response.arrayBuffer())),
  })

  /**
   * Large whole answers go one after the other, each read only once its turn
   * comes: neither the phone nor this computer holds more than one.
   */
  let largeAnswers = Promise.resolve()
  const sendInTurn = (
    answer: () => Promise<ComputerMessage>,
    { signal }: AbortController,
  ) => {
    const sent = largeAnswers.then(async () => {
      if (signal.aborted) return
      for (const text of framed(await answer())) {
        if (!link.hasRoom()) await link.room()
        link.send(text)
      }
    })
    largeAnswers = sent.catch(() => {})
    return sent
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
          if (!link.hasRoom()) await link.room()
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
    } else if (length > STREAM_FROM_BYTES) {
      await sendInTurn(
        () => wholeAnswer(message.id, response, responseHeaders),
        abort,
      )
    } else {
      send(await wholeAnswer(message.id, response, responseHeaders))
    }
    timing.debug(
      `${message.method} ${url.pathname} ${response.status} in ${Math.round(performance.now() - start)} ms`,
    )
  }

  const answerHttp = async (
    message: Extract<PhoneMessage, { type: 'http' }>,
  ) => {
    if (requests.size >= MAX_REQUESTS) {
      send({ type: 'http', id: message.id, status: 503, headers: [], body: '' })
      return
    }
    const abort = new AbortController()
    requests.set(message.id, abort)
    const isRead = message.method === 'GET'
    try {
      if (isRead) await reads.begin()
      if (!abort.signal.aborted) await forwardHttp(message, abort)
    } catch (error) {
      if (abort.signal.aborted) return
      logger.warn('Tunneled request failed', { error: String(error) })
      send({ type: 'http', id: message.id, status: 502, headers: [], body: '' })
    } finally {
      if (isRead) reads.end()
      uploads.delete(message.id)
      requests.delete(message.id)
    }
  }

  const openSocket = (id: number, path: string) => {
    const url = toServerUrl(path)
    if (!url || sockets.size >= MAX_PAGES) {
      send({ type: 'ws-close', id })
      return
    }
    url.protocol = 'ws:'
    const outbox = createPageOutbox(link)
    const socket = target.openSocket(url, outbox)
    sockets.set(id, socket)
    outboxes.set(id, outbox)
    socket.onopen = () => outbox.send({ type: 'ws-open', id })
    socket.onmessage = ({ data }) => {
      if (outbox.waiting() > MAX_PAGE_WAITING) {
        logger.warn('A live page is too far behind: closed', {
          path: url.pathname,
        })
        outbox.drop()
        socket.onmessage = null
        socket.close()
      } else if (typeof data === 'string') {
        outbox.send({ type: 'ws-message', id, data })
      } else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
        const bytes =
          data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        outbox.send({
          type: 'ws-message',
          id,
          data: toBase64(bytes),
          binary: true,
        })
      }
    }
    socket.onclose = () => {
      sockets.delete(id)
      outboxes.delete(id)
      outbox.send({ type: 'ws-close', id })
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
      for (const outbox of outboxes.values()) outbox.drop()
      sockets.clear()
    },
  }
}
