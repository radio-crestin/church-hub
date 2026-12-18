import { useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { levelsAge, readLevel } from '../service/meterStore'
import type { StripLevel } from '../types'
import { follow, restingBallistics } from '../utils/ballistics'
import { drawMeterBar } from '../utils/drawMeterBar'

interface LevelMeterProps {
  /** The strip's path (`ch/01`, `main/st`). */
  stripId: string
  /** Left and right bars (the main LR). */
  stereo?: boolean
  /** A DCA's member strips: it shows the loudest of them, as the console's DCA meter. */
  members?: readonly string[]
  className?: string
}

/** Levels older than this are silence: the console stopped sending them. */
const STALE_MS = 500
const GAP = 1

/** The loudest of several strips' levels; undefined when none has one. */
function loudestOf(levels: (StripLevel | undefined)[]): number | undefined {
  const known = levels.flatMap((level) =>
    level === undefined ? [] : Array.isArray(level) ? level : [level],
  )
  return known.length > 0 ? Math.max(...known) : undefined
}

/**
 * A strip's thin level meter (docs/design/mixing.md "Meters and analysers"):
 * the level in `meter` green, in `meter-hot` amber above -6 dBFS, and a peak
 * tick that holds, then falls. Drawn on a canvas at the display's rate.
 */
export function LevelMeter({
  stripId,
  stereo,
  members,
  className,
}: LevelMeterProps) {
  const bars = useRef([restingBallistics(), restingBallistics()])
  const ref = useMeterCanvas((ctx, width, height, now) => {
    const read = () =>
      members ? loudestOf(members.map(readLevel)) : readLevel(stripId)
    const level = levelsAge(now) < STALE_MS ? read() : undefined
    const sides = Array.isArray(level) ? level : [level ?? -90, level ?? -90]
    const count = stereo ? 2 : 1
    const barWidth = (width - GAP * (count - 1)) / count
    for (let i = 0; i < count; i++) {
      const bar = bars.current[i]!
      follow(bar, stereo ? sides[i]! : Math.max(...sides), now)
      drawMeterBar(ctx, i * (barWidth + GAP), barWidth, height, bar)
    }
  })
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid={`mixing-meter-${stripId}`}
      className={`block rounded-sm ${className ?? ''}`}
    />
  )
}
