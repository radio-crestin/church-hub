import type { LiveEvent } from '../live-sync/readLiveStream'
import type { LiveSnapshot, LiveState } from '../live-sync/types'
import type { IceServer } from '../signaling/iceServers'
import type { ChangeNotice } from '../sync/cloud/committedChanges'

/**
 * A device in its church's mesh: a page or PC with the live stream open as
 * a mesh peer (`?mesh=1`), as the backend checked it (churchhub-backend
 * src/live/types.ts PeerInfo); never which device or user it is.
 */
export interface MeshPeer {
  /** Its stream's id: new each time the stream opens. */
  peerId: string
  /** The church PC: the others connect to it alone (star) when it is there. */
  isServer: boolean
  /** Its user may change what the church shows (control_room.control). */
  canControl: boolean
}

/** What a peer's ticket says, signed by the backend (verifyPeerTicket). */
export interface PeerClaims extends MeshPeer {
  v: 1
  churchId: string
  /** Epoch ms. */
  exp: number
}

/** What the devices tell each other over the mesh. */
export type MeshMessage =
  /** The state this device's screens show now (the PUT's id and state). */
  | { type: 'live'; id: string; state: LiveState; prevSeq: number }
  /** A write just committed to the church's change log (POST /sync changes). */
  | ({ type: 'changes' } & ChangeNotice)

/** What goes over a data channel: a message, a ticket, or one relayed. */
export type WireMessage =
  | MeshMessage
  | { type: 'ticket'; ticket: string }
  /** The PC passing on another peer's message (star): `from` as it verified it. */
  | { type: 'relay'; from: MeshPeer; message: MeshMessage }

/** What a verified peer sends after its ticket. */
export type PeerMessage = Exclude<WireMessage, { type: 'ticket' }>

/** The live-sync service's door to the mesh (the PC's, or the page's bridged). */
export interface LiveMeshPort {
  broadcast(message: MeshMessage): void
  onMessage(
    listener: (message: MeshMessage, from: MeshPeer) => void,
  ): () => void
  /**
   * A mesh that shares the live session's stream (MeshHost `sharedStream`):
   * the session opens it as a mesh peer and hands it the hello and the
   * mesh's events. Absent: the mesh follows a stream of its own.
   */
  stream?: MeshStreamHandlers
}

/** What a mesh hears of the live stream it shares. */
export interface MeshStreamHandlers {
  onHello(hello: LiveSnapshot): void
  onOther(event: LiveEvent): void
}

/** The mesh stream's first event: who this peer is, and who else is there. */
export interface MeshHello {
  peerId: string
  peers: MeshPeer[]
  ticket: string
  /** The backend's Ed25519 public key (raw, base64url). */
  ticketKey: string
  iceServers?: IceServer[]
  /** The backend's clock (epoch ms) when it sent the hello: tickets expire by it. */
  now?: number
}

/** A connection's events, from the platform's WebRTC to the mesh. */
export interface RtcEvents {
  onOpen(): void
  onMessage(text: string): void
  onClose(): void
}

/** One WebRTC connection with its ordered data channel `live`. */
export interface RtcLink {
  /** The complete SDP (non-trickle ICE): offer or answer. */
  sdp: string
  send(text: string): void
  close(): void
}

/**
 * How a platform makes a mesh connection: the browser's RTCPeerConnection
 * (client features/live-mesh) or werift on the PC (weriftMeshRtc). Either
 * rejects when WebRTC can't be used (blocked, no candidates).
 */
export interface MeshRtc {
  offer(
    iceServers: IceServer[],
    events: RtcEvents,
  ): Promise<RtcLink & { accept(answerSdp: string): Promise<void> }>
  answer(
    offerSdp: string,
    iceServers: IceServer[],
    events: RtcEvents,
  ): Promise<RtcLink>
}

/** What a host gives the mesh: its WebRTC, and how it calls the backend. */
export interface MeshHost {
  rtc: MeshRtc
  /** The token's header, and the PC's installation (liveHeaders). */
  headers: Record<string, string>
  /**
   * The live session opens the one stream both follow (LiveMeshPort
   * `stream`): the PC's, so it keeps one stream open, not two.
   */
  sharedStream?: boolean
}
