import type { EqBand } from '../../utils/eqResponse'
import { eqResponse, logFrequencies } from '../../utils/eqResponse'

const FREQS = logFrequencies(48)
const WIDTH = 80
const HEIGHT = 28
/** ±15 dB fills the height. */
const RANGE_DB = 15

interface EqThumbnailProps {
  bands: EqBand[]
  /** The EQ is switched off: the curve is drawn fainter. */
  isOff: boolean
  label: string
}

/** A strip's EQ curve, small: what the EQ does at a glance, in greys. */
export function EqThumbnail({ bands, isOff, label }: EqThumbnailProps) {
  const response = eqResponse(bands, FREQS)
  const y = (db: number) =>
    HEIGHT / 2 -
    (Math.max(-RANGE_DB, Math.min(RANGE_DB, db)) / RANGE_DB) * (HEIGHT / 2 - 2)
  const path = FREQS.map(
    (_, i) =>
      `${i === 0 ? 'M' : 'L'}${((i / (FREQS.length - 1)) * WIDTH).toFixed(1)} ${y(response[i] ?? 0).toFixed(1)}`,
  ).join(' ')
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-7 w-full rounded-md bg-field"
    >
      <line
        x1="0"
        x2={WIDTH}
        y1={HEIGHT / 2}
        y2={HEIGHT / 2}
        className="stroke-line"
        strokeWidth="1"
      />
      <path
        d={path}
        fill="none"
        strokeWidth="1.5"
        className={isOff ? 'stroke-fg-hint' : 'stroke-fg'}
      />
    </svg>
  )
}
