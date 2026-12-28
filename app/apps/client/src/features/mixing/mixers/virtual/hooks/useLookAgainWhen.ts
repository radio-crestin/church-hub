import { useEffect, useRef } from 'react'

/** Looks for this computer's sound inputs anew once `isLost`: the one that is gone may be in another socket. */
export function useLookAgainWhen(isLost: boolean, lookAgain: () => void) {
  const latest = useRef(lookAgain)
  latest.current = lookAgain
  useEffect(() => {
    if (isLost) latest.current()
  }, [isLost])
}
