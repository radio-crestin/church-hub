import { useSyncExternalStore } from 'react'

import { targetSlot } from '../service/targetSlot'

/** The slot the effects browser adds to, and how to choose it. */
export function useTargetSlot(): [
  string | null,
  (slotId: string | null) => void,
] {
  const value = useSyncExternalStore(
    targetSlot.subscribe,
    targetSlot.get,
    targetSlot.get,
  )
  return [value, targetSlot.set]
}
