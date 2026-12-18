import { useCallback, useSyncExternalStore } from 'react'

import {
  isTrackClipped,
  subscribeTrackClips,
} from '../service/recordingLiveStore'

/** Whether a recording's track clipped since its clip light was last cleared. */
export function useTrackClipped(track: number): boolean {
  const snapshot = useCallback(() => isTrackClipped(track), [track])
  return useSyncExternalStore(subscribeTrackClips, snapshot, () => false)
}
