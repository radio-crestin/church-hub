import { useEffect, useReducer } from 'react'

import type { ShownCountdown } from '../types'
import { msLeft, secondsLeft } from '../utils/secondsLeft'

/** Past the turn of the second, for a timer that fires a moment early. */
const PAST_TURN_MS = 5

/**
 * The seconds left of a countdown, drawn again at each turn of its own
 * seconds, so every screen changes at the same moment.
 */
export function useSecondsLeft(countdown: ShownCountdown): number {
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  const runs = !countdown.ended && countdown.pausedMs === null

  useEffect(() => {
    if (!runs) return
    let timer: ReturnType<typeof setTimeout>
    const waitForTurn = () => {
      const left = msLeft(countdown)
      if (left === 0) return
      timer = setTimeout(
        () => {
          redraw()
          waitForTurn()
        },
        (left % 1000) + PAST_TURN_MS,
      )
    }
    waitForTurn()
    return () => clearTimeout(timer)
  }, [countdown, runs])

  return secondsLeft(countdown)
}
