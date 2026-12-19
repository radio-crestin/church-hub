import { useEffect, useRef } from 'react'

import { addMeterDraw } from '../../meters/utils/meterLoop'

/**
 * Runs `draw` on every frame of the meter loop (at the display's rate, only
 * while live frames come in): for what moves without rendering React, such
 * as a clock's text or the playhead.
 */
export function useFrameLoop(draw: (now: number) => void): void {
  const drawRef = useRef(draw)
  drawRef.current = draw
  useEffect(() => {
    drawRef.current(performance.now())
    return addMeterDraw((now) => drawRef.current(now))
  }, [])
}
