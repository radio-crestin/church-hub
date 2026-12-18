import { terminalSocketUrl } from './terminalSocketUrl'
import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingRequest } from '../../service/mixingRequest'
import {
  type BinarySocket,
  openBinarySocket,
} from '../../service/openBinarySocket'
import type { TerminalControl, TerminalHello } from '../types'

export interface TerminalViewerEvents {
  /** Attached (again): `reset` means clear the screen before the replay that follows. */
  onHello: (hello: TerminalHello) => void
  /** Output; `live` is false for the replay of what was printed before attaching. */
  onOutput: (bytes: Uint8Array, live: boolean) => void
  onSize: (size: { cols: number; rows: number; yours: boolean }) => void
  onExit: (code: number | null) => void
  /** The terminal was closed, or this person may not watch it: no more reconnects. */
  onGone: (reason: 'closed' | 'refused') => void
  onConnected: (connected: boolean) => void
}

const RETRY_MS = [250, 500, 1000, 2000, 4000]

/**
 * One viewer of a terminal (AI Mixing's lib/pty.ts over WebSocket): it gets
 * a ticket over the API, attaches on /ws/terminal from the offset it has, and
 * reattaches after a dropped connection with only what it missed. Closing it
 * detaches (the terminal keeps running).
 */
export class TerminalViewer {
  private socket: BinarySocket | null = null
  /** The stream offset after the last byte received; null before the first. */
  private offset: number | null = null
  private liveFrom = 0
  private attempt = 0
  private retry: ReturnType<typeof setTimeout> | null = null
  private stopped = false
  private suspended = false
  private size: { cols: number; rows: number }

  constructor(
    private readonly id: string,
    size: { cols: number; rows: number },
    private readonly events: TerminalViewerEvents,
  ) {
    this.size = size
    void this.connect()
  }

  write(data: string): void {
    this.socket?.send(JSON.stringify({ t: 'input', data }))
  }

  resize(cols: number, rows: number): void {
    if (cols === this.size.cols && rows === this.size.rows) return
    this.size = { cols, rows }
    this.socket?.send(JSON.stringify({ t: 'resize', cols, rows }))
  }

  /** This viewer is the one in use: the PTY takes its size. */
  activate(): void {
    this.socket?.send(JSON.stringify({ t: 'activate' }))
  }

  /** Off screen: detach, so nothing streams; `resume` picks up from the same offset. */
  suspend(): void {
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    this.suspended = true
    this.socket?.close()
    this.socket = null
    this.events.onConnected(false)
  }

  resume(): void {
    if (!this.suspended || this.stopped) return
    this.suspended = false
    this.attempt = 0
    void this.connect()
  }

  close(): void {
    this.stopped = true
    if (this.retry) clearTimeout(this.retry)
    this.socket?.close()
    this.socket = null
  }

  private async connect(): Promise<void> {
    if (this.stopped || this.suspended) return
    let ticket: string
    try {
      ;({ ticket } = await mixingRequest<{ ticket: string }>(
        `terminals/${this.id}/ticket`,
        {},
      ))
    } catch (error) {
      if (error instanceof MixingRequestError && error.status === 404) {
        return this.gone('closed')
      }
      if (error instanceof MixingRequestError && error.status < 500) {
        return this.gone('refused')
      }
      return this.reconnectLater()
    }
    if (this.stopped || this.suspended) return
    const query = new URLSearchParams({
      ticket,
      cols: String(this.size.cols),
      rows: String(this.size.rows),
      ...(this.offset !== null && { from: String(this.offset) }),
    })
    const url = terminalSocketUrl(query)
    if (!url) return this.reconnectLater()
    this.socket = openBinarySocket(url, {
      onOpen: () => {
        this.attempt = 0
        this.events.onConnected(true)
      },
      onText: (text) => this.control(text),
      onBytes: (bytes) => this.output(bytes),
      onClose: () => {
        this.socket = null
        this.events.onConnected(false)
        this.reconnectLater()
      },
    })
  }

  private control(text: string): void {
    let message: TerminalControl
    try {
      message = JSON.parse(text)
    } catch {
      return
    }
    switch (message.t) {
      case 'hello':
        this.offset = message.offset
        this.liveFrom = message.live
        this.events.onHello(message)
        return
      case 'size':
        this.events.onSize(message)
        return
      case 'exit':
        this.events.onExit(message.code)
        return
      case 'replaced':
        // Restarted in its place: start over from its first byte.
        this.offset = null
        return
      case 'closed':
        this.gone('closed')
    }
  }

  private output(bytes: Uint8Array): void {
    const start = this.offset ?? 0
    this.offset = start + bytes.length
    if (start >= this.liveFrom) return this.events.onOutput(bytes, true)
    // A frame may end the replay and go on with live output.
    const replayed = Math.min(bytes.length, this.liveFrom - start)
    this.events.onOutput(bytes.subarray(0, replayed), false)
    if (replayed < bytes.length) {
      this.events.onOutput(bytes.subarray(replayed), true)
    }
  }

  private reconnectLater(): void {
    if (this.stopped || this.suspended) return
    const delay = RETRY_MS[Math.min(this.attempt, RETRY_MS.length - 1)]
    this.attempt++
    this.retry = setTimeout(() => void this.connect(), delay)
  }

  private gone(reason: 'closed' | 'refused'): void {
    this.close()
    this.events.onGone(reason)
  }
}
