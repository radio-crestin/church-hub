import { useSyncExternalStore } from 'react'

import { broadcastTarget } from '../service/broadcastTarget'

/** The broadcast strip the effects browser adds to, while the desk is open. */
export function useBroadcastTarget(): string | null {
  return useSyncExternalStore(
    broadcastTarget.subscribe,
    broadcastTarget.get,
    broadcastTarget.get,
  )
}
