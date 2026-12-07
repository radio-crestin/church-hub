import { parseWireMessage } from './parseWireMessage'
import type {
  MeshPeer,
  PeerClaims,
  PeerMessage,
  RtcEvents,
  RtcLink,
  WireMessage,
} from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('live-mesh')

/** What one peer may send in a window; beyond it, its messages are dropped. */
const RATE = { messages: 100, windowMs: 10_000 }

export interface MeshLinkOptions {
  /** The other side, as the backend named it (its stream). */
  peer: MeshPeer
  /** Its ticket's claims, when the backend signed it for that peer; else null. */
  verify: (ticket: string) => Promise<PeerClaims | null>
  /** This device's current ticket, shown first on every channel. */
  ownTicket: () => string
  /** The time by the backend's clock, which tickets expire by. */
  now: () => number
  /** A message from the verified peer (a ticket is handled here). */
  onMessage: (message: PeerMessage, claims: PeerClaims) => void
  onOpen: () => void
  onClose: () => void
}

/**
 * One peer's connection in the mesh: once its channel opens, each side
 * shows its ticket; nothing else the other sends is taken until its ticket
 * checks out (a bad one closes it), nor after its ticket expires unless a
 * fresh one came. Messages are handled one at a time, in order, so one
 * that follows the ticket waits for the ticket's check.
 */
export function createMeshLink(options: MeshLinkOptions) {
  let rtc: RtcLink | null = null
  let claims: PeerClaims | null = null
  let opened = false
  let closed = false
  let queue = Promise.resolve()
  let sent = { since: 0, count: 0 }

  /** Whether the peer is within its rate (RATE), counting this message. */
  function withinRate(): boolean {
    const now = Date.now()
    if (now - sent.since >= RATE.windowMs) sent = { since: now, count: 0 }
    sent.count++
    if (sent.count === RATE.messages + 1) {
      logger.warning(`A mesh peer sends too much: ${options.peer.peerId}`)
    }
    return sent.count <= RATE.messages
  }

  const raw = (message: WireMessage) => {
    if (opened && !closed) rtc?.send(JSON.stringify(message))
  }
  const showTicket = () => raw({ type: 'ticket', ticket: options.ownTicket() })

  async function receive(text: string): Promise<void> {
    const message = parseWireMessage(text)
    if (!message) {
      logger.debug(`Unreadable mesh message from ${options.peer.peerId}`)
      return
    }
    if (message.type === 'ticket') {
      const verified = await options.verify(message.ticket)
      if (!verified) {
        logger.warning(
          `A mesh peer showed a bad ticket: ${options.peer.peerId}`,
        )
        close()
        return
      }
      claims = verified
      return
    }
    if (!claims || claims.exp <= options.now()) {
      logger.debug(`Mesh message before a valid ticket: dropped`)
      return
    }
    options.onMessage(message, claims)
  }

  function close(): void {
    if (closed) return
    closed = true
    rtc?.close()
    options.onClose()
  }

  const events: RtcEvents = {
    onOpen() {
      opened = true
      if (rtc) showTicket()
      options.onOpen()
    },
    onMessage(text) {
      if (!withinRate()) return
      queue = queue
        .then(() => receive(text))
        .catch((error) => logger.error(`Mesh message failed: ${error}`))
    },
    onClose: close,
  }

  return {
    peer: options.peer,
    events,
    /** The connection WebRTC made for this link (after `events` were given). */
    attach(link: RtcLink): void {
      if (closed) return link.close()
      rtc = link
      if (opened) showTicket()
    },
    /** Sends to a verified peer only: nothing leaves before its ticket checked out. */
    send(message: WireMessage): void {
      if (claims && claims.exp > options.now()) raw(message)
    },
    showTicket,
    claims: () => claims,
    isOpen: () => opened && !closed,
    close,
  }
}

export type MeshLink = ReturnType<typeof createMeshLink>
