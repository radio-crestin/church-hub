import { createLiveMesh } from './createLiveMesh'
import { lanFilteredMeshRtc } from './lanFilteredMeshRtc'
import { weriftMeshRtc } from './weriftMeshRtc'
import { liveHeaders } from '../live-sync/liveRequest'
import type { LiveTarget } from '../live-sync/liveUrl'

/**
 * The church PC's mesh (werift): the hub every page online connects to,
 * relaying between them. live-sync opens it with each church session,
 * whose stream it shares: the PC keeps one stream open.
 */
export function openPcMesh(target: LiveTarget) {
  return createLiveMesh(target, {
    rtc: lanFilteredMeshRtc(weriftMeshRtc),
    headers: liveHeaders(target),
    sharedStream: true,
  })
}
