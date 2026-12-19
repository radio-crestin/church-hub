import { useCallback, useSyncExternalStore } from 'react'

import { isClipped, subscribeClips } from '../service/meterStore'

/** Whether a strip clipped since its clip light was last cleared. */
export function useClipped(stripId: string): boolean {
  const snapshot = useCallback(() => isClipped(stripId), [stripId])
  return useSyncExternalStore(subscribeClips, snapshot, () => false)
}
