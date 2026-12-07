import { createLiveMesh } from './createLiveMesh'
import { weriftMeshRtc } from './weriftMeshRtc'
import { liveHeaders } from '../live-sync/liveRequest'
import type { LiveTarget } from '../live-sync/liveUrl'

/**
 * The church PC's mesh (werift): the hub every page online connects to,
 * relaying between them. live-sync opens it with each church session.
 */
export function openPcMesh(target: LiveTarget) {
  return createLiveMesh(target, {
    rtc: weriftMeshRtc,
    headers: liveHeaders(target),
  })
}
