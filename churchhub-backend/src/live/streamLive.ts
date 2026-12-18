import type { Context } from 'hono'
import type { IceServer } from '../signal/iceServers'
import type { SyncStore } from '../sync/state/ChurchState'
import { onChurchWritten } from '../sync/state/churchWrites'
import { serveEventStream } from '../utils/serveEventStream'
import { LIVE_RECHECK_MS } from './constants'
import type { LiveMessage, LiveRegistry, MeshPeerRecord } from './types'

/** Who opened the stream, and whether they still may follow it. */
export interface LiveStreamCaller {
  deviceId: string
  /** False once the device is revoked or its user may no longer view. */
  stillAllowed: () => Promise<boolean>
}

/** What a mesh stream (`?mesh=1`) carries besides a plain one's. */
export interface MeshStream {
  peer: MeshPeerRecord
  ticket: string
  ticketKey: string
  iceServers: IceServer[]
  /** Takes the peer off the mesh (registry.joinMesh's answer). */
  leave: () => void
}

/**
 * A church's live stream, as server-sent events: `hello` first (the
 * snapshot, and this connection's `peerId`), then `state` for every
 * accepted change in seq order (the writer's own too), `lease` when the PC
 * takes, releases or loses its lease, and `changes` after each /sync write.
 * A mesh stream's hello also has the other peers, its ticket, the ticket
 * key and the ICE servers; it alone gets `peer-join`, `peer-leave` and the
 * `signal`s sent to it. Messages arriving before the hello is out wait for
 * it; a change it already holds is not sent again. The caller is checked
 * again each time the church's state is written (a device revoked, a role
 * changed) and every minute besides, and the stream ends once they may no
 * longer follow it.
 */
export function streamLive(
  c: Context,
  registry: LiveRegistry,
  store: SyncStore,
  churchId: string,
  peerId: string,
  caller: LiveStreamCaller,
  mesh: MeshStream | null
): Response {
  return serveEventStream(c, async ({ send, close, onClose }) => {
    onClose(registry.openStream(churchId, caller.deviceId, peerId, close))
    if (mesh) onClose(mesh.leave)
    let checking = false
    const recheck = async () => {
      if (checking) return
      checking = true
      try {
        if (!(await caller.stillAllowed())) close()
      } finally {
        checking = false
      }
    }
    onClose(onChurchWritten(churchId, () => void recheck()))
    const fallback = setInterval(() => void recheck(), LIVE_RECHECK_MS)
    onClose(() => clearInterval(fallback))

    let sentSeq = -1
    /** Whether this stream gets the message (`data`, as every stream sends it). */
    const isFor = (message: LiveMessage) => {
      switch (message.type) {
        case 'state':
          if (message.change.seq <= sentSeq) return false
          sentSeq = message.change.seq
          return true
        case 'lease':
        case 'changes':
          return true
        case 'peer-join':
          return !!mesh && message.peer.peerId !== peerId
        case 'peer-leave':
          return !!mesh && message.peerId !== peerId
        case 'signal':
          return !!mesh && message.to === peerId
      }
    }
    const deliver = (message: LiveMessage, data: string) => {
      if (isFor(message)) void send(message.type, data)
    }
    let waiting: [LiveMessage, string][] | null = []
    onClose(
      registry.subscribe(churchId, (message, data) =>
        waiting ? waiting.push([message, data]) : deliver(message, data)
      )
    )
    const snapshot = await registry.snapshot(store, churchId)
    sentSeq = snapshot.seq
    void send(
      'hello',
      JSON.stringify({
        ...snapshot,
        peerId,
        ...(mesh && {
          peers: registry.meshPeers(churchId).filter((peer) => peer.peerId !== peerId),
          // The backend's clock, which tickets' expiry is told by.
          now: Date.now(),
          ticket: mesh.ticket,
          ticketKey: mesh.ticketKey,
          iceServers: mesh.iceServers,
        }),
      })
    )
    const early = waiting
    waiting = null
    for (const [message, data] of early) deliver(message, data)
  })
}
