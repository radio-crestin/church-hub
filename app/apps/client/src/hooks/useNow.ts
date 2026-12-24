import { useEffect, useState } from 'react'

/**
 * The time, updated on each second: synced to the second's start, so a clock
 * never drifts.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>
    const tick = () => {
      const time = new Date()
      setNow(time)
      timeoutId = setTimeout(tick, 1000 - time.getMilliseconds())
    }
    tick()
    return () => clearTimeout(timeoutId)
  }, [])

  return now
}
