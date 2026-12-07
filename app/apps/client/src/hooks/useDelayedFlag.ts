import { useEffect, useState } from 'react'

/**
 * `flag`, but turning true only once it has stayed true for `delayMs`: a
 * state that usually passes in a blink (a quick save) never flashes on screen.
 * It turns false at once.
 */
export function useDelayedFlag(flag: boolean, delayMs: number): boolean {
  const [delayed, setDelayed] = useState(false)

  useEffect(() => {
    if (!flag) {
      setDelayed(false)
      return
    }
    const timer = setTimeout(() => setDelayed(true), delayMs)
    return () => clearTimeout(timer)
  }, [flag, delayMs])

  return delayed
}
