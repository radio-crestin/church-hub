import type { RoutingRestore } from '../types'

/**
 * Routing waiting to be put back by hand: what an earlier run left, or what
 * a recording or playback that is over couldn't put back. The routing of
 * the recording running now, or of the playback, goes back on its own.
 */
export function waitingRestores(
  restores: RoutingRestore[],
  runningId: string | undefined,
  playing: boolean,
): RoutingRestore[] {
  return restores.filter(
    (restore) =>
      restore.fromEarlierRun ||
      (restore.owner === 'recording'
        ? restore.recordingId !== runningId
        : !playing),
  )
}
