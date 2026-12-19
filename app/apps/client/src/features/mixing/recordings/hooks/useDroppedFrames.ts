import { useCallback, useSyncExternalStore } from 'react'

import {
  readDroppedFrames,
  subscribeDroppedFrames,
} from '../service/recordingLiveStore'
import type { Recording } from '../types'

/** The frames a recording lost: live while it runs, else what it saved. */
export function useDroppedFrames(recording: Recording): number {
  const snapshot = useCallback(
    () => Math.max(recording.droppedFrames, readDroppedFrames(recording.id)),
    [recording.droppedFrames, recording.id],
  )
  return useSyncExternalStore(
    subscribeDroppedFrames,
    snapshot,
    () => recording.droppedFrames,
  )
}
