import { createLogger } from '../../utils/logger'
import type { LiveMeshPort } from '../live-mesh/types'
import { catchUpChanges, catchUpOnConnect } from '../sync/cloud/catchUpChanges'
import {
  type ChangeNotice,
  onChangesCommitted,
} from '../sync/cloud/committedChanges'
import type { NoticeSource } from '../sync/cloud/heardNotices'

const logger = createLogger('live-sync')

/** Reads at once a write another device announced (the mesh or the stream). */
export function catchUp(notice: ChangeNotice, from: NoticeSource): void {
  catchUpChanges(notice, from).catch((error) =>
    logger.error(`Catching up on the church's changes failed: ${error}`),
  )
}

/** Reads at once the writes the backend told while its stream was closed. */
export function catchUpMissed(): void {
  catchUpOnConnect().catch((error) =>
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
      console.log('[T279]', 'mesh send changes', notice.seq) || mesh.broadcast({ type: 'changes', ...notice }), // DEBUG-T279
    ),
    mesh.onMessage((message) => {
      if (message.type === 'changes') console.log('[T279]', 'mesh got changes', message.seq) || catchUp(message, 'peer') // DEBUG-T279
    }),
  ]
  return () => {
    for (const stop of stops) stop()
  }
}
