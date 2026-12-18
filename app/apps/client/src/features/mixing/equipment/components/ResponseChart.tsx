import { type PointerEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useBoxSize } from '~/features/slides-deck/editor/hooks/useBoxSize'
import type { ResponsePoint } from '../types'
import { dbRange } from '../utils/dbRange'
import { dbText } from '../utils/dbText'
import { hzText } from '../utils/hzText'
import { hzToX, xToHz } from '../utils/logAxis'

interface ResponseChartProps {
  /** The curve, 0 dB at 1 kHz. */
  points: ResponsePoint[]
  /** What it shows, for screen readers. */
  label: string
}

const HEIGHT = 220
const GRID_HZ = [100, 1000, 10000]
const EDGE_HZ = [50, 200, 500, 2000, 5000]

/**
 * A mic's frequency response as a console draws it: dB up and down around
 * 0 at 1 kHz, frequency across on a 20 Hz – 20 kHz log axis. The curve in
 * `text`, the grid in `border`; pointing at it reads the level there.
 */
export function ResponseChart({ points, label }: ResponseChartProps) {
  const { t } = useTranslation('mixing')
  const box = useRef<HTMLDivElement>(null)
  const width = useBoxSize(box).width || 600
  const [hover, setHover] = useState<ResponsePoint | null>(null)
  const range = dbRange(points)
  const step = range > 15 ? 10 : 5
  const toY = (db: number) => HEIGHT / 2 - (db / range) * (HEIGHT / 2 - 12)
  const levels = Array.from(
    { length: (2 * range) / step + 1 },
    (_, i) => range - i * step,
  )
  const path = points
    .map(
      ([hz, db], i) =>
        `${i === 0 ? 'M' : 'L'}${hzToX(hz, width).toFixed(1)} ${toY(db).toFixed(1)}`,
    )
    .join(' ')
  const nearest = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const hz = xToHz(event.clientX - rect.left, width)
    return points.reduce((best, p) =>
      Math.abs(Math.log(p[0] / hz)) < Math.abs(Math.log(best[0] / hz))
        ? p
        : best,
    )
  }

  return (
    <div ref={box} className="relative overflow-hidden rounded-lg bg-field">
      <p
        aria-live="polite"
        className="pointer-events-none absolute right-2 top-1.5 text-xs tabular-nums text-fg-label"
      >
        {hover
          ? `${hzText(hover[0])} · ${dbText(hover[1])}`
          : t('equipment.chart.point')}
      </p>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={label}
        data-testid="mixing-equipment-response"
        onPointerMove={(e) => setHover(nearest(e))}
        onPointerLeave={() => setHover(null)}
        className="block select-none"
      >
        {EDGE_HZ.map((hz) => (
          <line
            key={hz}
            x1={hzToX(hz, width)}
            x2={hzToX(hz, width)}
            y1={0}
            y2={HEIGHT}
            strokeDasharray="2 4"
            className="stroke-line"
          />
        ))}
        {GRID_HZ.map((hz) => (
          <g key={hz}>
            <line
              x1={hzToX(hz, width)}
              x2={hzToX(hz, width)}
              y1={0}
              y2={HEIGHT}
              className="stroke-line"
            />
            <text
              // Near the right edge the label sits left of its line.
              x={hzToX(hz, width) + (hzToX(hz, width) > width - 48 ? -4 : 4)}
              textAnchor={hzToX(hz, width) > width - 48 ? 'end' : 'start'}
              y={HEIGHT - 6}
              fontSize="12"
              className="fill-fg-hint tabular-nums"
            >
              {hzText(hz)}
            </text>
          </g>
        ))}
        {levels.map((db) => (
          <g key={db}>
            <line
              x1={0}
              x2={width}
              y1={toY(db)}
              y2={toY(db)}
              className={db === 0 ? 'stroke-line-strong' : 'stroke-line'}
            />
            {Math.abs(db) !== range && (
              <text
                x={4}
                y={toY(db) - 3}
                fontSize="12"
                className="fill-fg-hint tabular-nums"
              >
                {db > 0 ? `+${db}` : db}
              </text>
            )}
          </g>
        ))}
        <path
          d={path}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-fg"
        />
        {hover && (
          <g className="pointer-events-none">
            <line
              x1={hzToX(hover[0], width)}
              x2={hzToX(hover[0], width)}
              y1={0}
              y2={HEIGHT}
              className="stroke-line-strong"
            />
            <circle
              cx={hzToX(hover[0], width)}
              cy={toY(hover[1])}
              r={4}
              strokeWidth="2"
              className="fill-field stroke-fg"
            />
          </g>
        )}
      </svg>
    </div>
  )
}
