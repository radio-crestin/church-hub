import { axisPercent } from '../../rooms/ringout/axisPercent'

interface SpectrumUnderlayProps {
  /** Levels across 20 Hz – 20 kHz, low to high. */
  points: { f: number; db: number }[]
}

/** A spectrum drawn faint behind an EQ curve, on the curve's own axis, scaled to its loudest and quietest point. */
export function SpectrumUnderlay({ points }: SpectrumUnderlayProps) {
  if (points.length < 2) return null
  const levels = points.map((p) => p.db)
  const top = Math.max(...levels)
  const span = Math.max(1, top - Math.min(...levels))
  // The loudest point reaches four fifths up: the curve's labels stay clear.
  const y = (db: number) => 100 - ((db - top + span) / span) * 80
  const line = points
    .map((p) => `${axisPercent(p.f).toFixed(2)},${y(p.db).toFixed(2)}`)
    .join(' L')
  const first = axisPercent(points[0]?.f ?? 20).toFixed(2)
  const last = axisPercent(points.at(-1)?.f ?? 20000).toFixed(2)
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-testid="shown-eq-spectrum"
      className="absolute inset-0 h-full w-full"
    >
      <path d={`M${first},100 L${line} L${last},100 Z`} className="fill-line" />
    </svg>
  )
}
