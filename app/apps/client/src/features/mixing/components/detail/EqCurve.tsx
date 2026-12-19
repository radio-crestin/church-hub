import { type PointerEvent, type ReactNode, useRef } from 'react'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import {
  bandGainDb,
  bandHasGain,
  type EqBand,
  eqResponse,
  logFrequencies,
} from '../../utils/eqResponse'

interface EqCurveProps {
  bands: EqBand[]
  /** The curve it replaces: drawn dashed behind (a shown EQ's before). */
  before?: EqBand[]
  /** The selected band's index; -1 for none. */
  selected?: number
  disabled?: boolean
  onSelect?: (index: number) => void
  /** A handle dragged: its band's frequency and gain (null for a cut), and whether the drag ended. Without it the curve is a picture: its handles can't be grabbed. */
  onDrag?: (
    index: number,
    change: { f: number; g: number | null },
    end: boolean,
  ) => void
  /** What it shows, for screen readers. */
  label: string
  /** Drawn behind the curve on its 20 Hz – 20 kHz axis (the live analyser). */
  underlay?: ReactNode
  testId?: string
}

const WIDTH = 320
const HEIGHT = 132
const MAX_DB = 18
const MIN_F = 20
const MAX_F = 20000
const SPAN = Math.log(MAX_F / MIN_F)
const FREQS = logFrequencies(160)
const GRID_F = [50, 100, 200, 500, 1000, 2000, 5000, 10000]
const GRID_DB = [-12, -6, 0, 6, 12]
const LABELS: [number, string][] = [
  [100, '100'],
  [1000, '1k'],
  [10000, '10k'],
]

const toX = (f: number) => (Math.log(f / MIN_F) / SPAN) * WIDTH
const toY = (db: number) =>
  HEIGHT / 2 - (Math.max(-MAX_DB, Math.min(MAX_DB, db)) / MAX_DB) * (HEIGHT / 2)
const fromX = (x: number) =>
  MIN_F * Math.exp((Math.max(0, Math.min(WIDTH, x)) / WIDTH) * SPAN)
const fromY = (y: number) => ((HEIGHT / 2 - y) / (HEIGHT / 2)) * MAX_DB

/** Three significant figures, as the console steps a frequency. */
const roundF = (f: number) => Number(f.toPrecision(3))
const roundG = (g: number) => Math.round(Math.max(-15, Math.min(15, g)) * 4) / 4

function curvePath(bands: EqBand[]): string {
  const response = eqResponse(bands, FREQS)
  return FREQS.map(
    (f, i) =>
      `${i === 0 ? 'M' : 'L'}${toX(f).toFixed(1)} ${toY(response[i] ?? 0).toFixed(1)}`,
  ).join(' ')
}

/**
 * The EQ's curve in greys (docs/design/mixing.md "Devices"): the summed
 * response in `text`, the grid in `border`, a 12px handle per band (a 44px
 * hit area on touch); the selected band has a focus ring. Dragging a handle
 * moves its frequency across and its gain up and down, as one change each.
 * Without `onDrag` it is a picture of values (Changes, an agent's): the
 * curve it replaces dashed behind, nothing to grab.
 */
export function EqCurve({
  bands,
  before,
  selected = -1,
  disabled,
  onSelect,
  onDrag,
  label,
  underlay,
  testId = 'mixing-eq-curve',
}: EqCurveProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{
    index: number
    last: { f: number; g: number | null }
    /** A tap only selects the band: only a moved handle writes and logs a change. */
    moved: boolean
  } | null>(null)
  const isCoarse = useMediaQuery('(pointer: coarse)')
  const half = bands.length / 2

  const pointIn = (event: PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    }
  }

  const changeAt = (index: number, event: PointerEvent) => {
    const { x, y } = pointIn(event)
    const band = bands[index]
    return {
      f: roundF(fromX(x)),
      g: band && bandHasGain(band.type) ? roundG(fromY(y)) : null,
    }
  }

  const onPointerDown =
    (index: number) => (event: PointerEvent<SVGCircleElement>) => {
      if (disabled || event.button !== 0) return
      event.preventDefault()
      svgRef.current?.setPointerCapture(event.pointerId)
      onSelect?.(index)
      const band = bands[index]
      drag.current = {
        index,
        last: {
          f: band?.f ?? 1000,
          g: band && bandHasGain(band.type) ? band.g : null,
        },
        moved: false,
      }
    }

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const current = drag.current
    if (!current) return
    const next = changeAt(current.index, event)
    if (next.f === current.last.f && next.g === current.last.g) return
    current.last = next
    current.moved = true
    onDrag?.(current.index, next, false)
  }

  const onPointerUp = () => {
    const current = drag.current
    if (!current) return
    drag.current = null
    if (current.moved) onDrag?.(current.index, current.last, true)
  }

  return (
    <div className="relative rounded-lg bg-field">
      {underlay}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        data-testid={testId}
        {...(onDrag && {
          onPointerMove,
          onPointerUp,
          onPointerCancel: onPointerUp,
        })}
        // A curve that can't be dragged leaves the page free to scroll under a finger.
        className={`relative block w-full select-none ${disabled || !onDrag ? '' : 'touch-none'}`}
      >
        {GRID_F.map((f) => (
          <line
            key={f}
            x1={toX(f)}
            x2={toX(f)}
            y1={0}
            y2={HEIGHT}
            strokeWidth="1"
            className="stroke-line"
          />
        ))}
        {GRID_DB.map((db) => (
          <line
            key={db}
            x1={0}
            x2={WIDTH}
            y1={toY(db)}
            y2={toY(db)}
            strokeWidth="1"
            className={db === 0 ? 'stroke-line-strong' : 'stroke-line'}
          />
        ))}
        {LABELS.map(([f, text]) => (
          <text
            key={f}
            x={toX(f) + 3}
            y={HEIGHT - 4}
            fontSize="12"
            strokeWidth="3"
            strokeLinejoin="round"
            // A halo of the field under each label: it keeps its contrast over the analyser.
            className="fill-fg-hint stroke-field tabular-nums [paint-order:stroke]"
          >
            {text}
          </text>
        ))}
        {before && before.length > 0 && (
          <path
            d={curvePath(before)}
            fill="none"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            className="stroke-fg-hint"
            data-testid="mixing-eq-curve-before"
          />
        )}
        <path
          d={curvePath(bands)}
          fill="none"
          strokeWidth="1.5"
          strokeLinejoin="round"
          className="stroke-fg"
        />
        {bands.map((band, index) => {
          const x = toX(band.f)
          const y = toY(
            bandHasGain(band.type)
              ? band.g
              : bandGainDb(band, band.f, index < half),
          )
          const isSelected = index === selected
          return (
            <g
              key={index}
              data-testid={`mixing-eq-handle-${index + 1}`}
              data-selected={isSelected}
            >
              {isSelected && (
                <circle
                  cx={x}
                  cy={y}
                  r={9}
                  fill="none"
                  strokeWidth="2"
                  className="stroke-focus"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={6}
                strokeWidth="1.5"
                className="fill-raised stroke-fg"
              />
              {onDrag && (
                <circle
                  cx={x}
                  cy={y}
                  r={isCoarse ? 22 : 10}
                  fill="transparent"
                  onPointerDown={onPointerDown(index)}
                  className={disabled ? 'cursor-not-allowed' : 'cursor-grab'}
                />
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
