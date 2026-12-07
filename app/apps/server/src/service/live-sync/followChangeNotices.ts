import { createLogger } from '../../utils/logger'
import type { LiveMeshPort } from '../live-mesh/types'
import { catchUpChanges } from '../sync/cloud/catchUpChanges'
import {
  type ChangeNotice,
  onChangesCommitted,
} from '../sync/cloud/committedChanges'

const logger = createLogger('live-sync')

/** Reads at once a write another device announced (the mesh or the stream). */
export function catchUp(notice: ChangeNotice): void {
  catchUpChanges(notice).catch((error) =>
    logger.error(`Catching up on the church's changes failed: ${error}`),
  )
}

/**
 * The entity sync's fast path (T-3044): each write this device commits is
 * announced to its peers over the mesh, and each one they announce is read
 * at once. The change log stays the truth; this only says when to read it.
 * Returns its stopper.
 */
export function followChangeNotices(
  mesh: LiveMeshPort | undefined,
): () => void {
  if (!mesh) return () => {}
  const stops = [
    onChangesCommitted((notice) =>
      mesh.broadcast({ type: 'changes', ...notice }),
    ),
    mesh.onMessage((message) => {
      if (message.type === 'changes') catchUp(message)
    }),
  ]
  return () => {
    for (const stop of stops) stop()
  }
}
