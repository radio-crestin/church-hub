import { useTranslation } from 'react-i18next'

import type { PolarPattern } from '../types'
import { PATTERN_FLOOR_DB, patternGainDb } from '../utils/patternGainDb'

interface PolarPlotProps {
  pattern: PolarPattern
  /** The angles of most rejection, one side (mirrored on the other). */
  nullsDeg: number[]
}

const SIZE = 200
const C = SIZE / 2
const R = C - 16
const RINGS = [0, -10, -20]

/** Where a level at an angle sits: 0° (the front) at the top, -30 dB at the centre. */
function polarPoint(deg: number, db: number): [number, number] {
  const r = (R * (db - PATTERN_FLOOR_DB)) / -PATTERN_FLOOR_DB
  const a = (deg * Math.PI) / 180
  return [C + r * Math.sin(a), C - r * Math.cos(a)]
}

/** A mic's pickup pattern from above, front at the top, rings at 0, -10 and -20 dB; its nulls marked. */
export function PolarPlot({ pattern, nullsDeg }: PolarPlotProps) {
  const { t } = useTranslation('mixing')
  const path = Array.from({ length: 181 }, (_, i) => {
    const [x, y] = polarPoint(i * 2, patternGainDb(pattern, i * 2))
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join(' ')
  const nulls = nullsDeg.flatMap((d) => (d % 180 === 0 ? [d] : [d, 360 - d]))

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={t('equipment.polar.label', {
        pattern: t(`equipment.patterns.${pattern}`),
      })}
      data-testid="mixing-equipment-polar"
      className="block h-auto w-full max-w-[200px] rounded-lg bg-field"
    >
      {RINGS.map((db) => (
        <circle
          key={db}
          cx={C}
          cy={C}
          r={(R * (db - PATTERN_FLOOR_DB)) / -PATTERN_FLOOR_DB}
          fill="none"
          className={db === 0 ? 'stroke-line-strong' : 'stroke-line'}
        />
      ))}
      {[0, 90].map((deg) => {
        const [x1, y1] = polarPoint(deg, 0)
        const [x2, y2] = polarPoint(deg + 180, 0)
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            className="stroke-line"
          />
        )
      })}
      <text x={C + 4} y={12} fontSize="12" className="fill-fg-hint">
        0°
      </text>
      <text x={C + 4} y={SIZE - 4} fontSize="12" className="fill-fg-hint">
        180°
      </text>
      <path
        d={path}
        fill="none"
        strokeWidth="2"
        strokeLinejoin="round"
        className="stroke-fg"
      />
      {nulls.map((deg) => {
        const [x, y] = polarPoint(deg, 0)
        return (
          <line
            key={deg}
            x1={C}
            y1={C}
            x2={x}
            y2={y}
            strokeDasharray="3 3"
            className="stroke-fg-hint"
          />
        )
      })}
    </svg>
  )
}
