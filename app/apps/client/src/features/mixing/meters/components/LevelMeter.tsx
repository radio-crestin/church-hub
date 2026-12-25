import { useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { levelsAge, readLevel, STALE_MS } from '../service/meterStore'
import { follow, restingBallistics } from '../utils/ballistics'
import { drawMeterBar, meterBarLook } from '../utils/drawMeterBar'

interface LevelMeterProps {
  /** The strip's path (`ch/01`, `main/st`). */
  stripId: string
  /** Left and right bars (the main LR). */
  stereo?: boolean
  className?: string
}

const GAP = 1

/**
 * A strip's thin level meter (docs/design/mixing.md "Meters and analysers"):
 * the level in `meter` green, in `meter-hot` amber above -6 dBFS, and a peak
 * tick that holds, then falls. Drawn on a canvas at the display's rate.
 */
export function LevelMeter({ stripId, stereo, className }: LevelMeterProps) {
  const bars = useRef([restingBallistics(), restingBallistics()])
  const count = stereo ? 2 : 1
  const ref = useMeterCanvas(
    (ctx, width, height) => {
      const barWidth = (width - GAP * (count - 1)) / count
      for (let i = 0; i < count; i++)
        drawMeterBar(
          ctx,
          i * (barWidth + GAP),
          barWidth,
          height,
          bars.current[i]!,
        )
    },
    (pixels, now) => {
      const level = levelsAge(now) < STALE_MS ? readLevel(stripId) : undefined
      const sides = Array.isArray(level) ? level : [level ?? -90, level ?? -90]
      let look = ''
      for (let i = 0; i < count; i++) {
        const bar = bars.current[i]!
        follow(bar, stereo ? sides[i]! : Math.max(...sides), now)
        look += `${meterBarLook(bar, pixels)}|`
      }
      return look
    },
  )
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid={`mixing-meter-${stripId}`}
      className={`block rounded-sm ${className ?? ''}`}
    />
  )
}
