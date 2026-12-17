import { useRef } from 'react'

import { useMeterCanvas } from '../hooks/useMeterCanvas'
import { useMeterWatch } from '../hooks/useMeterWatch'
import { readRta } from '../service/meterStore'
import { meterColors } from '../utils/meterColors'
import {
  frequencyPosition,
  rtaFrequencies,
  rtaPosition,
} from '../utils/rtaScale'

interface RtaSpectrumProps {
  /** Under the EQ curve: a faint fill; the analyser's own: a fill with its outline. */
  variant: 'underlay' | 'analyser'
  /** Points the analyser at this strip while on screen, and draws only while it measures it (the EQ's own). */
  source?: string
  className?: string
  testId?: string
}

const RTA = ['rta'] as const
const STALE_MS = 500
const FALL_DB_PER_S = 30

/**
 * The live analyser as a filled spectrum in greys (`text-hint` at low
 * opacity, docs/design/mixing.md "Devices"), on the EQ curve's 20 Hz – 20 kHz
 * axis. Bands rise at once and fall back smoothly.
 */
export function RtaSpectrum({
  variant,
  source,
  className,
  testId,
}: RtaSpectrumProps) {
  useMeterWatch(RTA, source ?? null, source !== undefined)
  const shown = useRef<number[]>([])
  const lastAt = useRef(0)
  const ref = useMeterCanvas((ctx, width, height, now) => {
    const rta = readRta()
    const current =
      rta &&
      now - rta.at < STALE_MS &&
      (source === undefined || rta.source === source)
    const bins = current ? rta.bins : null
    const seconds = lastAt.current
      ? Math.min(0.25, (now - lastAt.current) / 1000)
      : 0
    lastAt.current = now
    const count = bins?.length ?? shown.current.length
    if (count === 0) return
    const levels = shown.current
    for (let i = 0; i < count; i++) {
      const target = bins?.[i] ?? -90
      levels[i] = Math.max(target, (levels[i] ?? -90) - FALL_DB_PER_S * seconds)
    }
    const frequencies = rtaFrequencies(count)
    const colors = meterColors()
    ctx.beginPath()
    ctx.moveTo(0, height)
    frequencies.forEach((f, i) => {
      ctx.lineTo(
        frequencyPosition(f) * width,
        height * (1 - rtaPosition(levels[i]!)),
      )
    })
    ctx.lineTo(width, height)
    ctx.closePath()
    ctx.fillStyle = colors.hint
    ctx.globalAlpha = variant === 'underlay' ? 0.22 : 0.35
    ctx.fill()
    ctx.globalAlpha = variant === 'underlay' ? 0.45 : 0.9
    ctx.strokeStyle = colors.hint
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.globalAlpha = 1
  })
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid={testId}
      className={`block ${className ?? ''}`}
    />
  )
}
