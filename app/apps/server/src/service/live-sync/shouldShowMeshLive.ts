import { isOwnLive, shownLive } from './liveShown'
import type { LiveLease } from './types'
import type { MeshMessage, MeshPeer } from '../live-mesh/types'

type MeshLive = Extract<MeshMessage, { type: 'live' }>

/** The PC holds the live state: only what it presents is shown. */
export const pcHoldsLease = (lease: LiveLease | null) =>
  lease !== null && lease.expiresAt > Date.now()

/**
 * Whether a peer's live state, straight over the mesh, goes on this
 * device's screens before the backend confirms it: not on the PC (it never
 * follows a browser's lead), nor from a browser while the PC holds the
 * lease (the backend refuses its write), nor one this device wrote or
 * already shows, nor one older than what it shows (`prevSeq` is the seq
 * its sender showed when it sent it). The mesh drops a peer's live state
 * already when its user may not change what the church shows.
 */
export function shouldShowMeshLive(
  message: MeshLive,
  from: MeshPeer,
  here: { isPc: boolean; lease: LiveLease | null },
): boolean {
  if (here.isPc) return false
  if (pcHoldsLease(here.lease) && !from.isServer) return false
  if (isOwnLive(message.id) || message.id === shownLive().id) return false
  return message.prevSeq >= shownLive().seq
}
