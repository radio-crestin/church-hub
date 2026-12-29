import { createUnframer, sendFramed } from './framing'
import type { ComputerMessage, PhoneMessage } from './tunnelProtocol'

export interface TunnelResponse {
  status: number
  headers: Array<[string, string]>
  /** Whole, or as it arrives. */
  body: Uint8Array | ReadableStream<Uint8Array>
}

export interface TunnelSocketEvents {
  onOpen: () => void
  /** A text frame, or a binary one's bytes. */
  onMessage: (data: string | ArrayBuffer) => void
  onClose: () => void
}

export interface Tunnel {
  request: (
    message: Omit<
      Extract<PhoneMessage, { type: 'http' }>,
      'type' | 'id' | 'stream'
    >,
    /** Aborted: the computer stops sending, and the request is rejected. */
    signal?: AbortSignal,
    /** Its body in parts, sent as the way there takes them (takesUploads). */
    upload?: ReadableStream<Uint8Array>,
  ) => Promise<TunnelResponse>
  /** Whether a large upload can go in parts: the computer said it takes them. */
  takesUploads: () => boolean
  openSocket: (
    path: string,
    events: TunnelSocketEvents,
  ) => {
    send: (data: string) => void
    close: () => void
  }
  onClose: (listener: () => void) => void
  /** Ends the tunnel: its onClose listeners are called. */
  close: () => void
}

/** Raw bytes of one part of an upload: as text it fits one channel message. */
const UPLOAD_PART_BYTES = 8_700

const fromBytes = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

const toBytes = (base64: string) =>
  Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))

/**
 * The text channel a tunnel runs over: a WebRTC data channel to the
 * computer, or the messages of the worker running the server in this
 * browser (browser-server).
 */
export interface TunnelChannel {
  send(text: string): void
  close(): void
  onmessage: ((event: MessageEvent) => void) | null
  onclose: ((event: Event) => void) | null
}

/**
 * Requests and WebSockets to a server over an open channel (it replays
 * them: server service/remote-access/tunnelSession.ts).
 */
export function createTunnel(
  channel: TunnelChannel,
  /** Resolves when `channel` can take more; without it uploads go whole. */
  drained?: () => Promise<void>,
): Tunnel {
  let nextId = 0
  const pending = new Map<number, (response: TunnelResponse) => void>()
  /** Bodies arriving in parts. */
  const bodies = new Map<number, ReadableStreamDefaultController<Uint8Array>>()
  const sockets = new Map<number, TunnelSocketEvents>()
  let takesBodyParts = false
  const closeListeners: Array<() => void> = []
  const send = (message: PhoneMessage) =>
    sendFramed((text) => channel.send(text), message)

  channel.onmessage = (event) =>
    receive(typeof event.data === 'string' ? event.data : '')
  const receive = createUnframer((raw) => {
    const message = raw as ComputerMessage
    switch (message.type) {
      case 'hello':
        takesBodyParts = message.takesBodyParts === true
        break
      case 'http':
        pending.get(message.id)?.({
          status: message.status,
          headers: message.headers,
          body: toBytes(message.body),
        })
        pending.delete(message.id)
        break
      case 'http-head':
        pending.get(message.id)?.({
          status: message.status,
          headers: message.headers,
          body: new ReadableStream<Uint8Array>({
            start: (controller) => void bodies.set(message.id, controller),
            cancel: () => {
              bodies.delete(message.id)
              send({ type: 'http-cancel', id: message.id })
            },
          }),
        })
        pending.delete(message.id)
        break
      case 'http-data':
        bodies.get(message.id)?.enqueue(toBytes(message.data))
        break
      case 'http-end': {
        const body = bodies.get(message.id)
        bodies.delete(message.id)
        if (message.failed) body?.error(new TypeError('The file broke off'))
        else body?.close()
        break
      }
      case 'ws-open':
        sockets.get(message.id)?.onOpen()
        break
      case 'ws-message':
        sockets
          .get(message.id)
          ?.onMessage(
            message.binary ? toBytes(message.data).buffer : message.data,
          )
        break
      case 'ws-close':
        sockets.get(message.id)?.onClose()
        sockets.delete(message.id)
        break
    }
  })

  /** Sends an upload as fast as the channel takes it, until it is answered. */
  const sendUpload = async (
    id: number,
    upload: ReadableStream<Uint8Array>,
    isOver: () => boolean,
  ) => {
    const reader = upload.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      for (let at = 0; at < value.length; at += UPLOAD_PART_BYTES) {
        await drained?.()
        if (isOver()) return void reader.cancel()
        const part = value.subarray(at, at + UPLOAD_PART_BYTES)
        send({ type: 'http-body', id, data: fromBytes(part) })
      }
    }
    send({ type: 'http-body-end', id })
  }

  let closed = false
  /**
   * Once, whichever comes first: the channel's close event, or close() (a
   * failed connection can end the channel without that event).
   */
  const shutdown = () => {
    if (closed) return
    closed = true
    for (const resolve of pending.values()) {
      resolve({ status: 503, headers: [], body: new Uint8Array() })
    }
    pending.clear()
    for (const body of bodies.values()) {
      body.error(new TypeError('The computer is out of reach'))
    }
    bodies.clear()
    for (const socket of sockets.values()) socket.onClose()
    sockets.clear()
    for (const listener of closeListeners) listener()
  }
  channel.onclose = shutdown

  // A closed tunnel answers at once, as shutdown does, rather than throwing:
  // the app may still call it until its owner swaps a new one in.
  return {
    request: (message, signal, upload) =>
      new Promise((resolve, reject) => {
        signal?.throwIfAborted()
        if (closed) {
          resolve({ status: 503, headers: [], body: new Uint8Array() })
          return
        }
        const id = ++nextId
        pending.set(id, resolve)
        signal?.addEventListener(
          'abort',
          () => {
            const body = bodies.get(id)
            if (!body && !pending.has(id)) return
            pending.delete(id)
            bodies.delete(id)
            send({ type: 'http-cancel', id })
            body?.error(signal.reason)
            reject(signal.reason)
          },
          { once: true },
        )
        if (!upload) {
          send({ type: 'http', id, ...message, stream: true })
          return
        }
        send({ type: 'http', id, ...message, stream: true, bodyFollows: true })
        const isOver = () => !pending.has(id) || closed
        sendUpload(id, upload, isOver).catch(reject)
      }),
    takesUploads: () => takesBodyParts && drained !== undefined,
    openSocket: (path, events) => {
      const id = ++nextId
      if (closed) {
        queueMicrotask(events.onClose)
        return { send: () => {}, close: () => {} }
      }
      sockets.set(id, events)
      send({ type: 'ws-open', id, path })
      return {
        send: (data) => send({ type: 'ws-send', id, data }),
        close: () => send({ type: 'ws-close', id }),
      }
    },
    onClose: (listener) => closeListeners.push(listener),
    close: () => {
      channel.close()
      shutdown()
    },
  }
}
