import { onPhoneSleep } from '~/features/phone-sleep'
import { onTunnelOpened } from '~/features/remote-access/tunnel/tunnelState'
import { createLogger } from '~/utils/logger'
import {
  openServerSocket,
  type ServerSocket,
  type ServerSocketEvents,
} from './openServerSocket'
import { reconnectDelay } from './reconnectDelay'
import { restartServerClock, sampleServerClock } from './serverClock'
import type { PongMessage, ServerMessage } from './serverMessages'
import { getSocketInfo, updateSocketInfo } from './socketStore'

const logger = createLogger('WebSocket')

/**
 * A ping every 30 s keeps the server's 90 s stale check away and finds a
 * half-open socket (a phone that left the Wi-Fi) within about a minute. A
 * server that stops closes the socket itself: that is noticed at once.
 */
const PING_INTERVAL_MS = 30_000
const PONG_TIMEOUT_MS = 5_000
const MAX_MISSED_PONGS = 2
const PING = JSON.stringify({ type: 'ping' })

interface ServerConnectionHandlers {
  onMessage: (message: ServerMessage) => void
  /** The socket opened; `afterGap` when one was open before it. */
  onOpen: (afterGap: boolean) => void
}

/**
 * The window's one socket to the server: opens it, pings it, and reopens it
 * after a gap, the first retry fast and then ever longer (reconnectDelay).
 * Its state goes to the socket store (socketStore.ts).
 */
export class ServerConnection {
  private socket: ServerSocket | null = null
  private attempt = 0
  private hasConnected = false
  private countedDisconnect = false
  private stopped = true
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private pongTimer: ReturnType<typeof setTimeout> | null = null
  private pingSentAt = 0
  private asleep = false
  private stopWatching: Array<() => void> = []

  constructor(private readonly handlers: ServerConnectionHandlers) {}

  start(): void {
    this.stopped = false
    window.addEventListener('online', this.retryNow)
    this.stopWatching = [
      onPhoneSleep({ sleep: this.sleep, wake: this.wake }),
      // A phone's tunnel back (after a drop or a sleep): its socket at once.
      onTunnelOpened(this.retryNow),
    ]
    this.connect()
  }

  stop(): void {
    this.stopped = true
    window.removeEventListener('online', this.retryNow)
    for (const stop of this.stopWatching) stop()
    this.stopWatching = []
    this.clearReconnect()
    this.stopPing()
    const socket = this.socket
    this.socket = null
    socket?.close()
  }

  /**
   * Another account signed in here: a socket is who opened it (the server
   * checks its commands against that account), so a new one opens now,
   * without the old one's close scheduling a reconnect of its own.
   */
  reopen(): void {
    if (this.stopped) return
    this.clearReconnect()
    this.stopPing()
    const socket = this.socket
    this.socket = null
    socket?.close()
    this.attempt = 0
    this.connect()
  }

  send(message: Record<string, unknown>): Promise<boolean> {
    return this.socket?.send(JSON.stringify(message)) ?? Promise.resolve(false)
  }

  private connect(): void {
    if (this.stopped || this.asleep || this.socket) return
    updateSocketInfo({ status: 'connecting' })
    let mine: ServerSocket | null = null
    const isMine = () => mine !== null && this.socket === mine
    const events: ServerSocketEvents = {
      onOpen: () => {
        if (isMine()) this.opened()
      },
      onMessage: (text) => {
        if (isMine()) this.received(text)
      },
      onError: () => {
        if (!isMine()) return
        this.countDisconnect()
        updateSocketInfo((info) => ({
          status: 'error',
          missedPongs: info.missedPongs + 1,
        }))
      },
      onClose: () => {
        if (!isMine()) return
        this.socket = null
        this.closed()
      },
    }
    let opened: ReturnType<typeof openServerSocket>
    try {
      opened = openServerSocket(events)
    } catch (error) {
      // A malformed address: try again later, as after any failure.
      logger.error(`Opening the socket failed: ${error}`)
      updateSocketInfo((info) => ({
        status: 'error',
        missedPongs: info.missedPongs + 1,
      }))
      this.closed()
      return
    }
    if (!opened) {
      logger.warn('No server address: the socket stays closed')
      updateSocketInfo({ status: 'error' })
      return
    }
    mine = opened.socket
    this.socket = mine
    updateSocketInfo({ url: opened.url })
  }

  private opened(): void {
    this.attempt = 0
    this.countedDisconnect = false
    updateSocketInfo({
      status: 'connected',
      downSince: null,
      missedPongs: 0,
      disconnectCount: 0,
    })
    this.pingTimer = setInterval(() => this.ping(), PING_INTERVAL_MS)
    // At once: a countdown counts by the church computer's clock.
    restartServerClock()
    this.ping()
    this.handlers.onOpen(this.hasConnected)
    this.hasConnected = true
  }

  private received(text: string): void {
    let message: ServerMessage
    try {
      message = JSON.parse(text)
    } catch (error) {
      logger.warn(`Unreadable message from the server: ${error}`)
      return
    }
    if (message.type === 'pong') {
      this.clearPongTimer()
      const { now } = message as PongMessage
      if (now !== undefined) sampleServerClock(now, this.pingSentAt)
      if (getSocketInfo().missedPongs) updateSocketInfo({ missedPongs: 0 })
      return
    }
    this.handlers.onMessage(message)
  }

  private closed(): void {
    this.stopPing()
    this.countDisconnect()
    updateSocketInfo((info) => ({
      status: 'disconnected',
      downSince: info.downSince ?? Date.now(),
    }))
    if (this.stopped || this.asleep || this.reconnectTimer) return
    const delay = reconnectDelay(this.attempt++)
    logger.debug(`Reconnecting in ${delay} ms`)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, delay)
  }

  private ping(): void {
    const socket = this.socket
    if (!socket) return
    this.pingSentAt = Date.now()
    void socket.send(PING).then((sent) => {
      // Tauri sends asynchronously: the socket may have changed meanwhile.
      if (this.socket !== socket) return
      if (!sent) return this.missedPong()
      this.clearPongTimer()
      this.pongTimer = setTimeout(() => this.missedPong(), PONG_TIMEOUT_MS)
    })
  }

  private missedPong(): void {
    this.pongTimer = null
    const missedPongs = getSocketInfo().missedPongs + 1
    updateSocketInfo({ missedPongs })
    logger.debug(`Missed pong ${missedPongs}/${MAX_MISSED_PONGS}`)
    if (missedPongs < MAX_MISSED_PONGS || !this.socket) return
    // A half-open socket may take minutes to report its close: drop it now.
    logger.debug('Connection lost: no answer to the pings')
    const socket = this.socket
    this.socket = null
    socket.close()
    this.closed()
  }

  /** The network came back: try at once instead of waiting out the delay. */
  private readonly retryNow = () => {
    if (this.stopped || this.socket) return
    this.clearReconnect()
    this.attempt = 0
    this.connect()
  }

  /**
   * The phone app long in the background (onPhoneSleep): no pings and no
   * pushed state while nobody sees it, and no reconnecting either.
   */
  private readonly sleep = () => {
    logger.debug('In the background: closing the socket until shown')
    this.asleep = true
    this.clearReconnect()
    this.stopPing()
    const socket = this.socket
    this.socket = null
    socket?.close()
  }

  /**
   * Shown again: a fresh socket at once (the server sends the whole state
   * on open), as after any gap.
   */
  private readonly wake = () => {
    this.asleep = false
    this.retryNow()
  }

  private countDisconnect(): void {
    if (this.countedDisconnect) return
    this.countedDisconnect = true
    updateSocketInfo((info) => ({ disconnectCount: info.disconnectCount + 1 }))
  }

  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer)
    this.pingTimer = null
    this.clearPongTimer()
  }

  private clearPongTimer(): void {
    if (this.pongTimer) clearTimeout(this.pongTimer)
    this.pongTimer = null
  }

  private clearReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
  }
}
