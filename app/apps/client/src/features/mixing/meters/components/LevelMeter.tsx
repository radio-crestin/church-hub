import { useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { levelsAge, readLevel } from '../service/meterStore'
import { type Ballistics, follow, restingBallistics } from '../utils/ballistics'
import { meterColors } from '../utils/meterColors'
import { HOT_DB, meterPosition } from '../utils/meterScale'

interface LevelMeterProps {
  /** The strip's path (`ch/01`, `main/st`). */
  stripId: string
  /** Left and right bars (the main LR). */
  stereo?: boolean
  className?: string
}

/** Levels older than this are silence: the console stopped sending them. */
const STALE_MS = 500
const GAP = 1

function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  height: number,
  bar: Ballistics,
): void {
  const colors = meterColors()
  ctx.fillStyle = colors.field
  ctx.fillRect(x, 0, width, height)
  const top = height * (1 - meterPosition(bar.level))
  const hotTop = height * (1 - meterPosition(HOT_DB))
  ctx.fillStyle = colors.meter
  ctx.fillRect(x, Math.max(top, hotTop), width, height - Math.max(top, hotTop))
  if (top < hotTop) {
    ctx.fillStyle = colors.meterHot
    ctx.fillRect(x, top, width, hotTop - top)
  }
  if (bar.peak > -90) {
    ctx.fillStyle = bar.peak > HOT_DB ? colors.meterHot : colors.meter
    ctx.fillRect(x, height * (1 - meterPosition(bar.peak)), width, 2)
  }
}

/**
 * A strip's thin level meter (docs/design/mixing.md "Meters and analysers"):
 * the level in `meter` green, in `meter-hot` amber above -6 dBFS, and a peak
 * tick that holds, then falls. Drawn on a canvas at the display's rate.
 */
export function LevelMeter({ stripId, stereo, className }: LevelMeterProps) {
  const bars = useRef([restingBallistics(), restingBallistics()])
  const ref = useMeterCanvas((ctx, width, height, now) => {
    const level = levelsAge(now) < STALE_MS ? readLevel(stripId) : undefined
    const sides = Array.isArray(level) ? level : [level ?? -90, level ?? -90]
    const count = stereo ? 2 : 1
    const barWidth = (width - GAP * (count - 1)) / count
    for (let i = 0; i < count; i++) {
      const bar = bars.current[i]!
      follow(bar, stereo ? sides[i]! : Math.max(...sides), now)
      drawBar(ctx, i * (barWidth + GAP), barWidth, height, bar)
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
