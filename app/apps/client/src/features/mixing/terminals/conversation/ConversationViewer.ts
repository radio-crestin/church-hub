import { createLogger } from '~/utils/logger'
import type { ConversationControl, ConversationRequest } from './types'
import { MixingRequestError } from '../../service/MixingRequestError'
import { mixingRequest } from '../../service/mixingRequest'
import {
  type BinarySocket,
  openBinarySocket,
} from '../../service/openBinarySocket'
import { terminalSocketUrl } from '../service/terminalSocketUrl'

const logger = createLogger('mixing:terminals')

const RETRY_MS = [250, 500, 1000, 2000, 4000]

/**
 * One viewer of a session shown as a conversation: a ticket over the API,
 * then /ws/terminal, which sends the whole conversation on attach and each
 * item as it changes. It reattaches after a dropped connection or a switch
 * (`replaced`), and stops when the session is closed or refused.
 */
export class ConversationViewer {
  private socket: BinarySocket | null = null
  private attempt = 0
  private retry: ReturnType<typeof setTimeout> | null = null
  private stopped = false

  constructor(
    private readonly id: string,
    private readonly onMessage: (message: ConversationControl) => void,
    private readonly onConnected: (connected: boolean) => void,
    private readonly onGone: (reason: 'closed' | 'refused') => void,
  ) {
    void this.connect()
  }

  /** Whether it left: not while it (re)connects. */
  send(request: ConversationRequest): boolean {
    return this.socket?.send(JSON.stringify(request)) ?? false
  }

  close(): void {
    this.stopped = true
    if (this.retry) clearTimeout(this.retry)
    this.socket?.close()
    this.socket = null
  }

  private async connect(): Promise<void> {
    if (this.stopped) return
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
    if (this.stopped) return
    const url = terminalSocketUrl(new URLSearchParams({ ticket }))
    if (!url) return this.reconnectLater()
    this.socket = openBinarySocket(url, {
      onOpen: () => {
        this.attempt = 0
        this.onConnected(true)
      },
      onText: (text) => {
        let message: ConversationControl
        try {
          message = JSON.parse(text)
        } catch (error) {
          logger.warn('A conversation message could not be read', error)
          return
        }
        if (message.t === 'closed') this.gone('closed')
        else this.onMessage(message)
      },
      onBytes: () => {},
      onClose: () => {
        this.socket = null
        this.onConnected(false)
        this.reconnectLater()
      },
    })
  }

  private reconnectLater(): void {
    if (this.stopped) return
    const delay = RETRY_MS[Math.min(this.attempt, RETRY_MS.length - 1)]
    this.attempt++
    this.retry = setTimeout(() => void this.connect(), delay)
  }

  private gone(reason: 'closed' | 'refused'): void {
    this.close()
    this.onGone(reason)
  }
}
