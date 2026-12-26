import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { LIVE_IDLE_MS, LIVE_LEASE_TTL_MS, LIVE_SAVE_INTERVAL_MS } from './constants'
import { createLiveSaver, type LiveSaver } from './createLiveSaver'
import { createLiveStreams } from './createLiveStreams'
import { decodeLiveMessage } from './decodeLiveMessage'
import { publicPeer } from './publicPeer'
import { createMeshPeers } from './createMeshPeers'
import { readLiveRecord } from './readLiveRecord'
import type { LiveLease, LiveMessage, LiveRecord, LiveRegistry, LiveSnapshot } from './types'
import { writeLiveRecord } from './writeLiveRecord'

interface LiveChurch {
  record: LiveRecord
  lease: LiveLease | null
  leaseTimer?: ReturnType<typeof setTimeout>
  saver: LiveSaver
  /** When a caller last asked for it (epoch ms). */
  usedAt: number
}

const NOTHING_YET: LiveRecord = { seq: 0, id: null, state: null, writer: null, updatedAt: null }

/** The hub channel a church's live changes go through. */
const liveChannel = (churchId: string) => `live:${churchId}`

/** The lease while it holds, else null (its timer may not have run yet). */
const activeLease = (church: LiveChurch, now: number) =>
  church.lease && church.lease.expiresAt > now ? church.lease : null

const stopLeaseTimer = (church: LiveChurch) => {
  if (church.leaseTimer !== undefined) clearTimeout(church.leaseTimer)
}

const snapshotOf = (church: LiveChurch, now: number): LiveSnapshot => ({
  ...church.record,
  lease: activeLease(church, now),
  now,
})

/**
 * Every church's live presentation state in this process: a monotonic seq
 * per church (+1 per accepted change), the newest state, saved to the
 * states bucket as it changes (createLiveSaver), and the church PC's lease,
 * in memory only, and the mesh peers (streams opened with `?mesh=1`).
 * Changes, leases, peers, signals and /sync writes are fanned out through
 * `hub` on `live:<churchId>`. A church idle for `idleMs` (no stream, peer
 * or lease here, its state saved) is let go from memory. One replica
 * only: several need a shared seq, lease and peer list.
 */
export function createLiveRegistry(
  hub: SharedScreenHub,
  {
    leaseTtlMs = LIVE_LEASE_TTL_MS,
    saveIntervalMs = LIVE_SAVE_INTERVAL_MS,
    idleMs = LIVE_IDLE_MS,
  }: { leaseTtlMs?: number; saveIntervalMs?: number; idleMs?: number } = {}
): LiveRegistry {
  const churches = new Map<string, Promise<LiveChurch>>()
  /** The churches loaded, for the sweep that lets the idle ones go. */
  const loaded = new Map<string, LiveChurch>()
  const openStreams = createLiveStreams()
  const peers = createMeshPeers()

  const announce = (churchId: string, message: LiveMessage) =>
    hub.publish(liveChannel(churchId), JSON.stringify(message))

  async function load(store: SyncStore, churchId: string): Promise<LiveChurch> {
    const stored = await readLiveRecord(store, churchId)
    const church: LiveChurch = {
      record: stored?.record ?? NOTHING_YET,
      lease: null,
      usedAt: Date.now(),
      saver: createLiveSaver({
        etag: stored?.etag ?? null,
        latest: () => church.record,
        read: () => readLiveRecord(store, churchId),
        write: (record, etag) => writeLiveRecord(store, churchId, record, etag),
        adopt: (record) => {
          if (record.seq > church.record.seq) church.record = record
        },
        intervalMs: saveIntervalMs,
      }),
    }
    loaded.set(churchId, church)
    return church
  }

  /** Lets go of the churches nobody used for `idleMs` that hold nothing unsaved. */
  function sweep(): void {
    const now = Date.now()
    for (const [churchId, church] of loaded) {
      const idle =
        now - church.usedAt >= idleMs &&
        !activeLease(church, now) &&
        church.saver.idle() &&
        !openStreams.any(churchId) &&
        !peers.any(churchId)
      if (!idle) continue
      stopLeaseTimer(church)
      loaded.delete(churchId)
      churches.delete(churchId)
    }
  }
  const sweeping = setInterval(sweep, idleMs) as { unref?: () => void }
  sweeping.unref?.()

  /** The church, loaded once (absent from the bucket: seq 0). */
  function churchOf(store: SyncStore, churchId: string): Promise<LiveChurch> {
    const found = churches.get(churchId)
    const church = loaded.get(churchId)
    if (church) church.usedAt = Date.now()
    if (found) return found
    const loading = load(store, churchId)
    churches.set(churchId, loading)
    loading.catch(() => {
      if (churches.get(churchId) === loading) churches.delete(churchId)
    })
    return loading
  }

  /** Lets the lease lapse, announced, once its time passes unrenewed. */
  function armLeaseTimer(churchId: string, church: LiveChurch): void {
    stopLeaseTimer(church)
    const lease = church.lease
    if (!lease) return
    church.leaseTimer = setTimeout(() => {
      if (church.lease !== lease) return
      if (lease.expiresAt > Date.now()) return armLeaseTimer(churchId, church)
      church.lease = null
      announce(churchId, { type: 'lease', lease: null }).catch((error: Error) =>
        console.error('[live] announcing a lapsed lease failed:', error.message)
      )
    }, Math.max(0, lease.expiresAt - Date.now()))
  }

  return {
    async snapshot(store, churchId) {
      return snapshotOf(await churchOf(store, churchId), Date.now())
    },

    async publish(store, churchId, { id, state, writer }) {
      const church = await churchOf(store, churchId)
      const now = Date.now()
      const lease = activeLease(church, now)
      // The server device is the PC: only the others give way to its lease.
      if (lease && !writer.isServer) {
        throw new SyncError(409, 'pc_live', 'The church PC runs the presentation', { lease })
      }
      const change = { seq: church.record.seq + 1, id, state, writer, updatedAt: now }
      church.record = change
      church.saver.changed()
      await announce(churchId, { type: 'state', change })
      return change
    },

    async takeLease(store, churchId, deviceId) {
      const church = await churchOf(store, churchId)
      const now = Date.now()
      const before = activeLease(church, now)
      church.lease = { deviceId, expiresAt: now + leaseTtlMs }
      armLeaseTimer(churchId, church)
      // A renewal changes nothing anyone follows: only a new holder is announced.
      if (before?.deviceId !== deviceId) {
        await announce(churchId, { type: 'lease', lease: church.lease })
      }
      return snapshotOf(church, now)
    },

    async releaseLease(store, churchId, deviceId) {
      const church = await churchOf(store, churchId)
      if (church.lease?.deviceId !== deviceId) return
      const held = activeLease(church, Date.now())
      church.lease = null
      stopLeaseTimer(church)
      if (held) await announce(churchId, { type: 'lease', lease: null })
    },

    subscribe(churchId, listener) {
      return hub.subscribe(liveChannel(churchId), (raw) => {
        const { message, data } = decodeLiveMessage(raw)
        listener(message, data)
      })
    },

    streams(churchId) {
      return hub.viewers(liveChannel(churchId))
    },

    openStream: openStreams.open,

    ownsStream: openStreams.owns,
    joinMesh(churchId, peer) {
      const replaced = peers.add(churchId, peer)
      if (!replaced) {
        throw new SyncError(429, 'too_many_peers', 'This church has as many mesh peers as it takes')
      }
      const told = (step: string) => (error: Error) =>
        console.error(`[live] announcing a peer ${step} failed:`, error.message)
      const leave = (peerId: string) =>
        announce(churchId, { type: 'peer-leave', peerId }).catch(told('leave'))
      for (const old of replaced) {
        leave(old.peerId)
        openStreams.close(churchId, old.peerId)
      }
      announce(churchId, { type: 'peer-join', peer: publicPeer(peer) }).catch(told('join'))
      return () => {
        if (peers.remove(churchId, peer.peerId)) leave(peer.peerId)
      }
    },

    meshPeers: (churchId) => peers.list(churchId).map(publicPeer),

    meshPeer: (churchId, peerId) => peers.find(churchId, peerId),

    signal(churchId, from, to, data) {
      return announce(churchId, { type: 'signal', to, from, data })
    },

    announceChanges(churchId, changes) {
      return announce(churchId, { type: 'changes', changes })
    },

    async flush() {
      const loaded = await Promise.allSettled(churches.values())
      await Promise.all(
        loaded.map((result) => (result.status === 'fulfilled' ? result.value.saver.flush() : null))
      )
    },
  }
}
