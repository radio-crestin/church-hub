import { createUnframer, framed, sendFramed } from './framing'
import { takeLongAnswer } from './longAnswers'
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
 * Requests to read under way at once for one device, two more than a browser
 * asks a computer; the next ones wait their turn, unasked. One whose answer
 * takes a while gives its place back (longAnswers).
 */
const MAX_READS = 8
/**
 * What changes something, a click, has turns of its own: it never waits for
 * what is being read, and only a flood of them waits at all.
 */
const MAX_CHANGES = 24
const CHANGES = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
/** These take no body: one sent with them is left out. */
const READS = new Set(['GET', 'HEAD', 'OPTIONS'])
/** Requests of one device that may wait: far past what a page asks. */
const MAX_REQUESTS = 1000
/**
 * Live pages open at once over one link. Fewer than the messages the other
 * end puts together from pieces at once (framing's MAX_PENDING), as each may
 * be half way through one.
 */
const MAX_PAGES = 30

/**
 * Headers about the connection, which ends at the tunnel: never the phone's.
 * One that says where a request ends could make its body the next request.
 */
const DROPPED_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'te',
  'trailer',
  'upgrade',
  'expect',
  'keep-alive',
  'proxy-connection',
])

/** The part of a WebSocket a tunnel session uses. */
export interface TunnelSocket {
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  send(data: string): void
  close(): void
}

/** One request a tunnel session replays. */
export interface TunnelRequest {
  method: string
  headers: Array<[string, string]>
  body?: Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array>
  signal: AbortSignal
}

/** Where a tunnel session replays what comes in. */
export interface TunnelTarget {
  /** The server's origin: requests only ever reach it. */
  origin: string
  fetch(url: URL, request: TunnelRequest): Promise<Response>
  openSocket(url: URL, link: LinkShare): TunnelSocket
  /** The device is gone. */
  close?(): void
}

/** What waits for a device: what its live pages are sent and short answers, and the parts of longer ones. */
export type LinkLine = 'quick' | 'file'

/** The way back to the device. */
export interface TunnelLink {
  /** Sends it now, whatever waits. */
  send(text: string): void
  /**
   * Sends it when its turn comes and little waits before it; resolves then
   * (or once the link is closed). Every answer and live page sends each piece
   * so: a click's answer goes between a video's pieces rather than after them.
   */
  sendInLine(line: LinkLine, text: string): Promise<void>
}

/** A page of the same browser: it takes all at once, nothing waits. */
export const pageLink = (send: (text: string) => void): TunnelLink => ({
  send,
  sendInLine: async (_line, text) => send(text),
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
  const changes = createTurns(MAX_CHANGES)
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
        await link.sendInLine('file', text)
      }
    })
    largeAnswers = sent.catch(() => {})
    return sent
  }

  /** Sends a whole answer; what someone did is answered before what is being read. */
  const sendWhole = async (answer: ComputerMessage, isChange: boolean) => {
    const texts = [...framed(answer)]
    const line = isChange || texts.length === 1 ? 'quick' : 'file'
    for (const text of texts) await link.sendInLine(line, text)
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
          const data = toBase64(read.value.subarray(at, at + DATA_BYTES))
          const part: ComputerMessage = { type: 'http-data', id, data }
          await link.sendInLine('file', JSON.stringify(part))
          if (signal.aborted) return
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
    body: TunnelRequest['body'],
    abort: AbortController,
    endTurn: () => void,
  ) => {
    const url = toServerUrl(message.path)
    const isKnown = CHANGES.has(message.method) || READS.has(message.method)
    if (!url || !isKnown) {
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
      body,
      signal: abort.signal,
    })
    const responseHeaders: Array<[string, string]> = []
    response.headers.forEach((value, name) =>
      responseHeaders.push([name, value]),
    )
    // Unknown (NaN): it may never end (a page's live events), so in parts too.
    const length = Number(response.headers.get('Content-Length') ?? Number.NaN)
    const isLong = !(length <= STREAM_FROM_BYTES)
    // A page full of large pictures still gets the rest of what it asks.
    const giveBack = isLong ? takeLongAnswer() : null
    if (giveBack) endTurn()
    try {
      if (message.stream && response.body && isLong) {
        await sendInParts(message.id, response, responseHeaders, abort)
      } else if (!message.stream && length > TUNNEL_MAX_BODY_BYTES) {
        await response.body?.cancel()
        send({
          type: 'http',
          id: message.id,
          status: 413,
          headers: [],
          body: '',
        })
      } else if (length > STREAM_FROM_BYTES) {
        await sendInTurn(
          () => wholeAnswer(message.id, response, responseHeaders),
          abort,
        )
      } else {
        const answer = await wholeAnswer(message.id, response, responseHeaders)
        await sendWhole(answer, CHANGES.has(message.method))
      }
    } finally {
      giveBack?.()
    }
    timing.debug(
      `${message.method} ${url.pathname} ${response.status} in ${Math.round(performance.now() - start)} ms`,
    )
  }

  const answerHttp = async (
    message: Extract<PhoneMessage, { type: 'http' }>,
  ) => {
    // Its answer could not be told from the one under way.
    if (requests.has(message.id)) return
    if (requests.size >= MAX_REQUESTS) {
      send({ type: 'http', id: message.id, status: 503, headers: [], body: '' })
      return
    }
    const abort = new AbortController()
    requests.set(message.id, abort)
    const method = message.method.toUpperCase()
    const turns = CHANGES.has(method) ? changes : reads
    try {
      // Taken before its turn: the parts of an upload come meanwhile.
      const body = turns === changes ? bodyOf(message) : undefined
      const endTurn = await turns.begin()
      try {
        if (!abort.signal.aborted) {
          await forwardHttp({ ...message, method }, body, abort, endTurn)
        }
      } finally {
        endTurn()
      }
    } catch (error) {
      if (abort.signal.aborted) return
      logger.warn('Tunneled request failed', { error: String(error) })
      send({ type: 'http', id: message.id, status: 502, headers: [], body: '' })
    } finally {
      // Answered before it was all here (too large): nobody takes the rest.
      uploads.get(message.id)?.error(new Error('Answered before its end'))
      uploads.delete(message.id)
      requests.delete(message.id)
    }
  }

  const openSocket = (id: number, path: string) => {
    if (sockets.has(id)) return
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
      target.close?.()
    },
  }
}
