import type { RoutingRestore } from '../types'

/**
 * Routing waiting to be put back by hand: what an earlier run left, or what
 * a recording, playback or capture that is over couldn't put back. The
 * routing of the recording running now, of the playback, or of a capture at
 * a tap point (for its seconds), goes back on its own.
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
        : restore.owner === 'listening'
          ? !restore.running
          : !playing),
  )
}
