import { useEffect } from 'react'

import { broadcastTarget } from '../service/broadcastTarget'

/** Tells the effects browser which broadcast strip is selected, until the desk closes. */
export function useShareBroadcastTarget(at: string | null) {
  useEffect(() => {
    broadcastTarget.set(at)
    return () => broadcastTarget.set(null)
  }, [at])
}
