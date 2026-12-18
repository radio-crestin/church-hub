import { createMeshLink, type MeshLink } from './createMeshLink'
import { keepTicketFresh } from './keepTicketFresh'
import { meshRequest } from './meshRequest'
import { meshTargets, offersTo } from './meshTargets'
import { peerOf, routeMeshMessage } from './routeMeshMessage'
import { ticketClaims } from './ticketClaims'
import type {
  LiveMeshPort,
  MeshHello,
  MeshHost,
  MeshMessage,
  MeshPeer,
  MeshStreamHandlers,
  PeerClaims,
  PeerMessage,
} from './types'
import { verifyPeerTicket } from './verifyPeerTicket'
import { createLogger } from '../../utils/logger'
import { retryDelay } from '../backend/retryDelay'
import { followLiveStream } from '../live-sync/followLiveStream'
import type { LiveTarget } from '../live-sync/liveUrl'
import type { LiveEvent } from '../live-sync/readLiveStream'
import { ICE_SERVERS } from '../signaling/iceServers'

const logger = createLogger('live-mesh')

/** An offer the other side hasn't answered by then never will be. */
const ANSWER_MS = 15_000
/** A connection whose channel hasn't opened by then is given up. */
const OPEN_MS = 20_000
/** A lost connection is offered again after this, doubling up to a minute. */
const RECONNECT = { firstMs: 2000, maxMs: 60_000 }
/** A peer's offers are answered this often at most (each builds a connection). */
const ANSWER_EVERY_MS = 3000

type Listener = (message: MeshMessage, from: MeshPeer) => void
type Signal = { type: 'offer' | 'answer'; sdp: string }

const isSignal = (data: unknown): data is Signal =>
  typeof data === 'object' &&
  data !== null &&
  ((data as Signal).type === 'offer' || (data as Signal).type === 'answer') &&
  typeof (data as Signal).sdp === 'string'

/**
 * This device's part in its church's WebRTC mesh (T-3044): the live stream
 * opened as a mesh peer (its own, or the live session's: `sharedStream`)
 * names the others online; it connects to them
 * (to the PC alone when it is there, else to every other: meshTargets),
 * signaling through the backend, and every connection shows its ticket
 * before anything else goes over it. What the live-sync service
 * broadcasts goes to every verified peer; what they send comes back to it.
 * When WebRTC can't connect, nothing waits on it: the backend still
 * carries everything.
 */
export function createLiveMesh(target: LiveTarget, host: MeshHost) {
  const abort = new AbortController()
  const listeners = new Set<Listener>()
  const peers = new Map<string, MeshPeer>()
  const links = new Map<string, MeshLink>()
  const answers = new Map<string, (sdp: string) => void>()
  const failures = new Map<string, number>()
  const reconnects = new Map<string, ReturnType<typeof setTimeout>>()
  const answeredAt = new Map<string, number>()
  let hello: MeshHello | null = null
  /** How far the backend's clock is ahead of this device's. */
  let clockOffset = 0
  let self: MeshPeer | null = null
  let ticket = ''
  let stopRenewing = () => {}

  const iceServers = () => hello?.iceServers ?? ICE_SERVERS
  /** The time by the backend's clock, which tickets expire by. */
  const backendNow = () => Date.now() + clockOffset
  const isTarget = (peerId: string) =>
    self !== null &&
    meshTargets(self, [...peers.values()]).some((p) => p.peerId === peerId)

  function signal(to: MeshPeer, data: Signal): Promise<unknown> {
    return meshRequest(target, host.headers, '/signal', {
      from: self?.peerId,
      to: to.peerId,
      data,
    }).then(({ status }) => {
      if (status !== 204) throw new Error(`signal refused: ${status}`)
    })
  }

  function deliver(message: MeshMessage, from: MeshPeer): void {
    for (const listener of listeners) listener(message, from)
  }

  function onLinkMessage(
    link: MeshLink,
    message: PeerMessage,
    claims: PeerClaims,
  ): void {
    const route = routeMeshMessage(message, claims, self?.isServer === true)
    if (!route.deliver) {
      logger.debug(`Mesh ${message.type} from ${claims.peerId} dropped`)
      return
    }
    deliver(route.deliver.message, route.deliver.from)
    const relay = route.relay
    if (!relay) return
    for (const other of links.values()) if (other !== link) other.send(relay)
  }

  /** A link to `peer`, kept until it closes; one that closes may be offered again. */
  function openLink(peer: MeshPeer): MeshLink {
    links.get(peer.peerId)?.close()
    const opening = setTimeout(() => {
      if (!link.isOpen()) link.close()
    }, OPEN_MS)
    const link: MeshLink = createMeshLink({
      peer,
      verify: (shown) =>
        verifyPeerTicket(
          shown,
          hello?.ticketKey ?? '',
          { churchId: target.churchId, peerId: peer.peerId },
          backendNow(),
        ),
      ownTicket: () => ticket,
      now: backendNow,
      onMessage: (message, claims) => onLinkMessage(link, message, claims),
      onOpen: () => {
        clearTimeout(opening)
        failures.delete(peer.peerId)
        logger.debug(`Mesh connected to ${peer.peerId}`)
      },
      onClose: () => {
        clearTimeout(opening)
        if (links.get(peer.peerId) !== link) return
        links.delete(peer.peerId)
        logger.debug(`Mesh connection to ${peer.peerId} closed`)
        reconnectLater(peer)
      },
    })
    links.set(peer.peerId, link)
    return link
  }

  function reconnectLater(peer: MeshPeer): void {
    if (abort.signal.aborted || !self || !offersTo(self, peer)) return
    if (!isTarget(peer.peerId) || reconnects.has(peer.peerId)) return
    const count = (failures.get(peer.peerId) ?? 0) + 1
    failures.set(peer.peerId, count)
    const timer = setTimeout(
      () => {
        reconnects.delete(peer.peerId)
        reconcile()
      },
      retryDelay(count, RECONNECT),
    )
    reconnects.set(peer.peerId, timer)
  }

  function awaitAnswer(peerId: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        answers.delete(peerId)
        reject(new Error('no answer'))
      }, ANSWER_MS)
      answers.set(peerId, (sdp) => {
        clearTimeout(timer)
        answers.delete(peerId)
        resolve(sdp)
      })
    })
  }

  async function offer(peer: MeshPeer): Promise<void> {
    const link = openLink(peer)
    try {
      const rtc = await host.rtc.offer(iceServers(), link.events)
      link.attach(rtc)
      const answered = awaitAnswer(peer.peerId)
      await signal(peer, { type: 'offer', sdp: rtc.sdp })
      await rtc.accept(await answered)
    } catch (error) {
      logger.debug(`No mesh connection to ${peer.peerId}: ${error}`)
      link.close()
    }
  }

  async function answer(peer: MeshPeer, sdp: string): Promise<void> {
    const link = openLink(peer)
    try {
      const rtc = await host.rtc.answer(sdp, iceServers(), link.events)
      link.attach(rtc)
      await signal(peer, { type: 'answer', sdp: rtc.sdp })
    } catch (error) {
      logger.debug(`Mesh offer from ${peer.peerId} not answered: ${error}`)
      link.close()
    }
  }

  /** Connects to the peers it should, and lets go of the ones it shouldn't. */
  function reconcile(): void {
    if (!self || abort.signal.aborted) return
    const targets = meshTargets(self, [...peers.values()])
    const wanted = new Set(targets.map((peer) => peer.peerId))
    for (const [peerId, link] of links) if (!wanted.has(peerId)) link.close()
    for (const peer of targets) {
      const waiting = links.has(peer.peerId) || reconnects.has(peer.peerId)
      if (!waiting && offersTo(self, peer)) void offer(peer)
    }
  }

  function onSignal({ from, data }: { from: MeshPeer; data: unknown }): void {
    if (!self || !isSignal(data)) return
    if (data.type === 'answer') {
      answers.get(from.peerId)?.(data.sdp)
      return
    }
    // The backend vouches for `from`: one that just joined may beat its peer-join.
    if (!peers.has(from.peerId)) peers.set(from.peerId, peerOf(from))
    if (!offersTo(from, self) || !isTarget(from.peerId)) {
      logger.debug(`Mesh offer from ${from.peerId} not taken`)
      return
    }
    const now = Date.now()
    if (now - (answeredAt.get(from.peerId) ?? 0) < ANSWER_EVERY_MS) {
      logger.debug(`Mesh offer from ${from.peerId} too soon: not taken`)
      return
    }
    answeredAt.set(from.peerId, now)
    void answer(from, data.sdp)
  }

  function closeAll(): void {
    for (const timer of reconnects.values()) clearTimeout(timer)
    reconnects.clear()
    const open = [...links.values()]
    links.clear()
    for (const link of open) link.close()
  }

  /** A new stream: a new peer id and ticket, so every connection starts over. */
  function onHello(data: MeshHello): void {
    if (typeof data.ticket !== 'string' || !Array.isArray(data.peers)) {
      logger.debug('The backend has no mesh: live state goes through it alone')
      return
    }
    closeAll()
    stopRenewing()
    hello = data
    clockOffset = typeof data.now === 'number' ? data.now - Date.now() : 0
    ticket = data.ticket
    self = peerOf(ticketClaims(ticket))
    peers.clear()
    for (const peer of data.peers) peers.set(peer.peerId, peerOf(peer))
    failures.clear()
    stopRenewing = keepTicketFresh(
      target,
      host.headers,
      data,
      (fresh) => {
        ticket = fresh
        for (const link of links.values()) if (link.isOpen()) link.showTicket()
      },
      backendNow,
    )
    logger.debug(`Mesh peer ${data.peerId} with ${peers.size} other(s)`)
    reconcile()
  }

  function onEvent({ event, data }: LiveEvent): void {
    if (event === 'peer-join') {
      const peer = data as MeshPeer
      peers.set(peer.peerId, peerOf(peer))
    } else if (event === 'peer-leave') {
      const { peerId } = data as { peerId: string }
      peers.delete(peerId)
      failures.delete(peerId)
      answeredAt.delete(peerId)
      clearTimeout(reconnects.get(peerId))
      reconnects.delete(peerId)
    } else if (event === 'signal') {
      onSignal(data as { from: MeshPeer; data: unknown })
      return
    } else return
    reconcile()
  }

  const streamHandlers: MeshStreamHandlers = {
    onHello: (snapshot) => onHello(snapshot as unknown as MeshHello),
    onOther: onEvent,
  }
  const stream = host.sharedStream
    ? null
    : followLiveStream(
        target,
        { headers: host.headers, query: '?mesh=1' },
        { ...streamHandlers, onChange: () => {}, onLease: () => {} },
        abort.signal,
      )

  const port: LiveMeshPort = {
    broadcast(message) {
      for (const link of links.values()) link.send(message)
    },
    onMessage(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    ...(host.sharedStream && { stream: streamHandlers }),
  }

  return {
    ...port,
    /** The peers connected now, their tickets checked. */
    connected: (): MeshPeer[] =>
      [...links.values()].flatMap((link) => {
        const claims = link.claims()
        return claims && link.isOpen() ? [peerOf(claims)] : []
      }),
    async stop(): Promise<void> {
      abort.abort()
      stopRenewing()
      closeAll()
      listeners.clear()
      await stream
    },
  }
}

export type LiveMesh = ReturnType<typeof createLiveMesh>
