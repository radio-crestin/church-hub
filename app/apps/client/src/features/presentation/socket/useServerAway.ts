import { useEffect, useState } from 'react'

import { useSocketValue } from './socketStore'

/**
 * Whether no socket to the server has been open for `ms` or more: the
 * server stopped, or its socket went quiet and was dropped. Re-renders
 * only when that flips.
 */
export function useServerAway(ms: number): boolean {
  const downSince = useSocketValue((info) => info.downSince)
  const [away, setAway] = useState(false)

  useEffect(() => {
    if (downSince === null) {
      setAway(false)
      return
    }
    const left = downSince + ms - Date.now()
    setAway(left <= 0)
    if (left <= 0) return
    const timer = setTimeout(() => setAway(true), left)
    return () => clearTimeout(timer)
  }, [downSince, ms])

  return away
}
