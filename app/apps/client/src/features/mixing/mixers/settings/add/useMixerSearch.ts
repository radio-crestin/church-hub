import { useCallback, useEffect, useState } from 'react'

import { discoverConsoles } from '../../../service/discoverConsoles'
import type { DiscoveredConsole } from '../../../types'
import { mixerAddress } from '../mixerAddress'

/** Each round asks the network once and listens for 1.5 s. */
const ROUNDS = 4

/**
 * Looks for mixers on the network while the caller is on screen: a few
 * rounds, as a mixer or a router may miss one, then it rests until
 * `searchAgain`. Leaving stops it.
 */
export function useMixerSearch() {
  const [run, setRun] = useState(0)
  const [found, setFound] = useState<DiscoveredConsole[]>([])
  const [isSearching, setSearching] = useState(true)
  const [isError, setError] = useState(false)

  useEffect(() => {
    let stopped = false
    const search = async () => {
      let answered = false
      for (let round = 0; round < ROUNDS && !stopped; round++) {
        try {
          const mixers = await discoverConsoles()
          answered = true
          if (stopped) return
          setFound((before) => [
            ...new Map(
              [...before, ...mixers].map((m) => [mixerAddress(m), m]),
            ).values(),
          ])
        } catch {
          // Said below when no round worked.
          break
        }
      }
      if (stopped) return
      setError(!answered)
      setSearching(false)
    }
    void search()
    return () => {
      stopped = true
    }
  }, [run])

  const searchAgain = useCallback(() => {
    setFound([])
    setError(false)
    setSearching(true)
    setRun((n) => n + 1)
  }, [])

  return { found, isSearching, isError, searchAgain }
}
