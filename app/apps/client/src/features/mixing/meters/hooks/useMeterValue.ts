import { useEffect, useState } from 'react'

import { onLevelsFrame } from '../service/meterStore'

/** How often a number read from the meters is shown again: steady enough to read. */
const SHOW_EVERY_MS = 250

/**
 * One value of the levels frames as text-friendly state (a loudness in LUFS): taken from the frames as they arrive,
 * shown at most every 250 ms. No frames (nobody watches, the mix stopped): it stays as it last was, null at first.
 */
export function useMeterValue(key: string): number | null {
  const [value, setValue] = useState<number | null>(null)
  useEffect(() => {
    let shownAt = 0
    return onLevelsFrame((frame) => {
      const now = performance.now()
      if (now - shownAt < SHOW_EVERY_MS) return
      const level = frame.levels[key]
      if (typeof level !== 'number') return
      shownAt = now
      setValue(level)
    })
  }, [key])
  return value
}
