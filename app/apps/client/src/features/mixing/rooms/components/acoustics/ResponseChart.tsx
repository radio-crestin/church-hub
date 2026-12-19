import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { afterCurve } from '../../acoustics/afterCurve'
import { CHART_H, CHART_W, xOf, yOf } from '../../acoustics/chartScale'
import { GRID_DB, GRID_HZ } from '../../acoustics/constants'
import { correctionCurve } from '../../acoustics/correctionCurve'
import { curvePath } from '../../acoustics/curvePath'
import { formatHz } from '../../acoustics/formatHz'
import { modeLabel } from '../../acoustics/modeLabel'
import { nudgeBand } from '../../acoustics/nudgeBand'
import type { PeqBand, ResponseCurve, RoomMode } from '../../acoustics/types'
import { useBandDrag } from '../../hooks/useBandDrag'
import { useMinHitRadius } from '../../hooks/useMinHitRadius'

interface ResponseChartProps {
  measured?: ResponseCurve
  /** The level the EQ aims for. */
  target?: ResponseCurve
  bands: PeqBand[]
  modes: RoomMode[]
  selected: number | null
  onSelect: (index: number) => void
  /** Without it the points can't be moved (no mixing.control). */
  onBandChange?: (index: number, band: PeqBand) => void
}

const LEFT = 56
const BOTTOM = 44
/** Room for the last frequency label, centred on the right edge. */
const RIGHT = 28
/** Axis labels, in chart units: about 12 px at the chart's usual width. */
const LABEL = 22
const VIEW_BOX = `${-LEFT} -12 ${CHART_W + LEFT + RIGHT} ${CHART_H + BOTTOM + 12}`

/**
 * A speaker's response across 20 Hz-20 kHz: measured, its target, the EQ
 * correction (its numbered points dragged or nudged with the arrow keys) and
 * the response after it; the room's modes marked along the bottom.
 */
export function ResponseChart({
  measured,
  target,
  bands,
  modes,
  selected,
  onSelect,
  onBandChange,
}: ResponseChartProps) {
  const { t, i18n } = useTranslation('mixing')
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useBandDrag(svgRef, (i, band) => onBandChange?.(i, band))
  const hitRadius = useMinHitRadius(svgRef, 22, VIEW_BOX)
  const correction = useMemo(() => correctionCurve(bands), [bands])
  const after = useMemo(
    () => (measured ? afterCurve(measured, bands) : null),
    [measured, bands],
  )

  return (
    <svg
      ref={svgRef}
      viewBox={VIEW_BOX}
      className="w-full min-w-[36rem] select-none"
      role="group"
      aria-label={t('rooms.acoustics.chart')}
      data-testid="room-response-chart"
    >
      {GRID_HZ.map((f) => (
        <g key={f}>
          <line
            x1={xOf(f)}
            x2={xOf(f)}
            y1={0}
            y2={CHART_H}
            className="stroke-line"
          />
          <text
            x={xOf(f)}
            y={CHART_H + 32}
            textAnchor="middle"
            fontSize={LABEL}
            className="fill-fg-hint"
          >
            {formatHz(f, i18n.language, true)}
          </text>
        </g>
      ))}
      {GRID_DB.map((db) => (
        <g key={db}>
          <line
            x1={0}
            x2={CHART_W}
            y1={yOf(db)}
            y2={yOf(db)}
            className={db === 0 ? 'stroke-line-strong' : 'stroke-line'}
          />
          <text
            x={-10}
            y={yOf(db)}
            textAnchor="end"
            dominantBaseline="middle"
            fontSize={LABEL}
            className="fill-fg-hint tabular-nums"
          >
            {db > 0 ? `+${db}` : db}
          </text>
        </g>
      ))}
      {modes.map((mode) => (
        <line
          key={mode.freqHz}
          x1={xOf(mode.freqHz)}
          x2={xOf(mode.freqHz)}
          y1={CHART_H - 12}
          y2={CHART_H}
          strokeWidth={3}
          className="stroke-fg-hint"
        >
          <title>{modeLabel(t, mode, i18n.language)}</title>
        </line>
      ))}
      {target && (
        <path
          d={curvePath(target)}
          fill="none"
          strokeWidth={2}
          strokeDasharray="8 6"
          className="stroke-fg-hint"
          data-testid="room-response-target"
        />
      )}
      {after && (
        <path
          d={curvePath(after)}
          fill="none"
          strokeWidth={1.5}
          className="stroke-fg-label"
          data-testid="room-response-after"
        />
      )}
      {measured && (
        <path
          d={curvePath(measured)}
          fill="none"
          strokeWidth={2.5}
          className="stroke-fg"
          data-testid="room-response-measured"
        />
      )}
      <path
        d={curvePath(correction)}
        fill="none"
        strokeWidth={2.5}
        className="stroke-primary"
        data-testid="room-response-correction"
      />
      {bands.map((band, i) => (
        <g
          key={i}
          transform={`translate(${xOf(band.freqHz)} ${yOf(band.gainDb)})`}
          role="button"
          tabIndex={0}
          aria-pressed={selected === i}
          aria-label={t('rooms.acoustics.point', {
            n: i + 1,
            freq: formatHz(band.freqHz, i18n.language),
            gain: band.gainDb.toFixed(1),
          })}
          data-testid={`room-eq-point-${i + 1}`}
          className={onBandChange ? 'cursor-grab outline-none' : 'outline-none'}
          style={{ touchAction: 'none' }}
          onFocus={() => onSelect(i)}
          onKeyDown={(event) => {
            const next =
              onBandChange && nudgeBand(band, event.key, event.shiftKey)
            if (!next) return
            event.preventDefault()
            onBandChange(i, next)
          }}
          {...(onBandChange ? drag(i, band) : {})}
          onPointerDownCapture={() => onSelect(i)}
        >
          <circle r={hitRadius} className="fill-transparent" />
          {selected === i && (
            <circle
              r={17}
              strokeWidth={2.5}
              className="fill-none stroke-focus"
            />
          )}
          <circle r={12} className="fill-primary" />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={13}
            fontWeight={600}
            className="pointer-events-none fill-white"
          >
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  )
}
