import type { BrowserServer } from '~/features/browser-server'
import { browserMeshRtc } from './browserMeshRtc'
import { createLiveMesh } from '../../../../server/src/service/live-mesh'
import type { LiveTarget } from '../../../../server/src/service/live-sync/liveUrl'

/**
 * Puts the page running the church's server (the PC off) in the church's
 * WebRTC mesh (T-3044), while it runs it: what its server's live sync
 * broadcasts goes to the church's devices online at once, and what they
 * send reaches the server. Where WebRTC is blocked, the backend carries
 * everything as before. Returns how it leaves the mesh (another tab takes
 * the server over).
 */
export function startLiveMesh(
  server: BrowserServer,
  church: LiveTarget,
): () => Promise<void> {
  const mesh = createLiveMesh(church, {
    rtc: browserMeshRtc,
    headers: { Authorization: `Bearer ${church.token}` },
  })
  server.mesh.onSend((message) => mesh.broadcast(message))
  mesh.onMessage((message, from) => server.mesh.receive({ message, from }))
  return () => mesh.stop()
}
