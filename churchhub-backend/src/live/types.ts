import type { SyncStore } from '../sync/state/ChurchState'
import type { ObjectRef } from '../sync/types'

/** Who published a live state. */
export interface LiveWriter {
  deviceId: string
  isServer: boolean
  /** The writer's stream connection (its hello's peerId), when it named one. */
  peerId: string | null
}

/** The church PC's hold on the live state, while it runs the presentation. */
export interface LiveLease {
  deviceId: string
  /** Epoch ms; renewed by taking it again. */
  expiresAt: number
}

/** One accepted change, as fanned out (the stream's `state` event). */
export interface LiveChange {
  seq: number
  /** The writer's nonce of this state. */
  id: string
  /** Opaque to the backend (the app's portable LiveState). */
  state: object
  writer: LiveWriter
  /** When the backend accepted it. */
  updatedAt: number
}

/** The latest change, or nothing published yet (seq 0): what is persisted. */
export type LiveRecord =
  | LiveChange
  | { seq: 0; id: null; state: null; writer: null; updatedAt: null }

/** What GET answers and the stream's `hello` carries. */
export type LiveSnapshot = LiveRecord & { lease: LiveLease | null; now: number }

/**
 * A mesh peer as the other peers see it: a stream opened with `?mesh=1`,
 * as the backend checked it; never who is behind it.
 */
export interface PeerInfo {
  peerId: string
  isServer: boolean
  /** The device's user holds control_room.control (or it is the server, or a super admin). */
  canControl: boolean
}

/** A mesh peer as the registry keeps it: with the device that opened it. */
export type MeshPeerRecord = PeerInfo & { deviceId: string }

/** What a peer ticket says (signPeerTicket). */
export type PeerTicketClaims = PeerInfo & {
  v: 1
  churchId: string
  /** Epoch ms. */
  exp: number
}

/** An accepted /sync write, told to every live stream (`changes`). */
export interface LiveChanges {
  seq: number
  /** The church's seq before this write. */
  prevSeq: number
  /** The log segment it wrote, as head.json lists it; null when the path moved. */
  segment: ObjectRef | null
  deviceId: string
}

/** What goes through the hub on `live:<churchId>`, as JSON. */
export type LiveMessage =
  | { type: 'state'; change: LiveChange }
  | { type: 'lease'; lease: LiveLease | null }
  | { type: 'changes'; changes: LiveChanges }
  | { type: 'peer-join'; peer: PeerInfo }
  | { type: 'peer-leave'; peerId: string }
  | { type: 'signal'; to: string; from: PeerInfo; data: object }

/** A change a device asks to publish. */
export interface LivePublish {
  id: string
  state: object
  writer: LiveWriter
}

/**
 * Every church's live state in this process (createLiveRegistry): loaded
 * from the bucket on first use, persisted as it changes, fanned out
 * through the hub. One replica only: seq and lease live in this memory.
 */
export interface LiveRegistry {
  snapshot(store: SyncStore, churchId: string): Promise<LiveSnapshot>
  /** Accepts the change as the next seq; 409 pc_live while the PC holds the lease. */
  publish(store: SyncStore, churchId: string, change: LivePublish): Promise<LiveChange>
  /** Takes or renews the device's lease; answers the snapshot with it. */
  takeLease(store: SyncStore, churchId: string, deviceId: string): Promise<LiveSnapshot>
  /** Lets go of the device's lease, if it holds it. */
  releaseLease(store: SyncStore, churchId: string, deviceId: string): Promise<void>
  /**
   * Calls `listener` with each change and lease of the church, and its
   * event's data as JSON (serialized once for every stream); returns the
   * unsubscriber.
   */
  subscribe(churchId: string, listener: (message: LiveMessage, data: string) => void): () => void
  /** The streams open on the church now. */
  streams(churchId: string): Promise<number>
  /**
   * Counts a stream the device opened, closing its oldest past the
   * per-device cap (`close`); returns its removal, for when it ends.
   */
  openStream(churchId: string, deviceId: string, peerId: string, close: () => void): () => void
  /** Whether `peerId` is an open stream of the device. */
  ownsStream(churchId: string, deviceId: string, peerId: string): boolean
  /**
   * Lists the stream as a mesh peer and tells the others (`peer-join`):
   * one per device (its older one is closed), 30 per church with one
   * place kept for the church PC (else 429 too_many_peers). Returns its
   * leave (`peer-leave`).
   */
  joinMesh(churchId: string, peer: MeshPeerRecord): () => void
  /** The church's mesh peers, the most recent first (30 at most). */
  meshPeers(churchId: string): PeerInfo[]
  /** The mesh peer with this id in the church, or null. */
  meshPeer(churchId: string, peerId: string): MeshPeerRecord | null
  /** Hands `data` to the mesh peer `to`, from the peer `from`. */
  signal(churchId: string, from: PeerInfo, to: string, data: object): Promise<void>
  /** Tells every live stream of the church about an accepted /sync write. */
  announceChanges(churchId: string, changes: LiveChanges): Promise<void>
  /** Saves every change not in the bucket yet (shutdown). */
  flush(): Promise<void>
}
