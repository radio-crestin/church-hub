import { useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { levelsAge, readLevel, STALE_MS } from '../service/meterStore'
import { follow, restingBallistics } from '../utils/ballistics'
import { drawMeterBar, meterBarLook } from '../utils/drawMeterBar'

interface LevelBarProps {
  /** The level's name in the frames (`input:<device>`). */
  meterId: string
  className?: string
}

/** Fine enough a step to draw a bar again at any width it is given. */
const STEPS = 300

/** A level meter lying down, left to right: the same colours and fall as LevelMeter's. */
export function LevelBar({ meterId, className }: LevelBarProps) {
  const bar = useRef(restingBallistics())
  const ref = useMeterCanvas(
    (ctx, width, height) => {
      ctx.save()
      ctx.transform(0, 1, -1, 0, width, 0)
      drawMeterBar(ctx, 0, height, width, bar.current)
      ctx.restore()
    },
    (_pixels, now) => {
      const level = levelsAge(now) < STALE_MS ? readLevel(meterId) : undefined
      follow(
        bar.current,
        Array.isArray(level) ? Math.max(...level) : (level ?? -90),
        now,
      )
      return meterBarLook(bar.current, STEPS)
    },
  )
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid={`mixing-meter-${meterId}`}
      className={`block rounded-full ${className ?? ''}`}
    />
  )
}
