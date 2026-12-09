import { SECRET_PATTERN } from '../signal/constants'
import type { PcRoom, SyncStore } from './state/ChurchState'
import type { ChurchVersion } from './state/readChurch'
import { updateChurch } from './state/updateChurch'
import { SyncError } from './SyncError'
import { isRelayUrl } from './isRelayUrl'

/** The PC's room from a request body: null when its remote access is off. */
function parsePcRoom(body: unknown): PcRoom | null {
  const { room, relayUrl } = (body ?? {}) as { room?: unknown; relayUrl?: unknown }
  if (room === null) return null
  if (typeof room !== 'string' || !SECRET_PATTERN.test(room) || !isRelayUrl(relayUrl)) {
    throw new SyncError(400, 'invalid_request', 'room (or null) and relayUrl are required')
  }
  return { room, relayUrl: relayUrl.replace(/\/+$/, '') }
}

/**
 * Keeps where the church PC answers over WebRTC, written only when it
 * changed: its devices read it on every start instead of from the join
 * link they opened, so a new room reaches them too.
 */
export async function setPcRoom(
  store: SyncStore,
  church: ChurchVersion,
  body: unknown
): Promise<PcRoom | null> {
  const pcRoom = parsePcRoom(body)
  const same = (state: ChurchVersion['state']) =>
    JSON.stringify(state.pcRoom ?? null) === JSON.stringify(pcRoom) &&
    state.pcRoom !== undefined
  await updateChurch(
    store,
    church.state.id,
    async (state) => (same(state) ? null : { next: { ...state, pcRoom }, result: pcRoom }),
    church
  )
  return pcRoom
}
