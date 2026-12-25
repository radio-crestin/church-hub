import { useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { levelsAge, readGainReduction, STALE_MS } from '../service/meterStore'
import type { GainReduction } from '../types'
import { follow, restingBallistics } from '../utils/ballistics'
import { meterColors } from '../utils/meterColors'

interface GainReductionMeterProps {
  stripId: string
  /** One device's reduction (the automixer's too), or the deeper of the gate's and the compressor's. */
  device?: keyof GainReduction
  className?: string
  testId?: string
}

/** The deepest reduction drawn: the bar is full at this many dB. */
const RANGE_DB = 24

/**
 * How far the gate or compressor turns a strip down now: a thin bar that
 * grows down from the top, in `clip` red, falling back like a meter.
 */
export function GainReductionMeter({
  stripId,
  device,
  className,
  testId,
}: GainReductionMeterProps) {
  // The bar follows the reduction as a positive depth (dB turned down).
  const bar = useRef(restingBallistics())
  const depth = () =>
    Math.min(RANGE_DB, Math.max(0, bar.current.level + 90)) / RANGE_DB
  const ref = useMeterCanvas(
    (ctx, width, height) => {
      const colors = meterColors()
      ctx.fillStyle = colors.field
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = colors.clip
      ctx.fillRect(0, 0, width, height * depth())
    },
    (pixels, now) => {
      const gr =
        levelsAge(now) < STALE_MS ? readGainReduction(stripId) : undefined
      const reduction = device
        ? (gr?.[device] ?? 0)
        : Math.min(gr?.gate ?? 0, gr?.comp ?? 0)
      follow(bar.current, -reduction - 90, now)
      return String(Math.round(pixels * depth()))
    },
  )
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid={testId ?? `mixing-gr-${stripId}`}
      className={`block rounded-sm ${className ?? ''}`}
    />
  )
}
