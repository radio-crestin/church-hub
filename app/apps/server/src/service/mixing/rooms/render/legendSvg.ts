import { INK } from './renderColors'
import { svgLine, svgRect, svgText, textWidth } from './svg'
import type { HeatScale, OverlayLegend } from '../overlay/overlayTypes'
import { rampColor } from '../overlay/rampColor'

/** Steps the heat scale's bar is drawn in. */
const BAR_STEPS = 48

/** A stop's value, signed on a scale around zero, the last one with the unit. */
const tick = (value: number, scale: HeatScale, last: boolean) =>
  `${value > 0 && (scale.stops[0]?.[0] ?? 0) < 0 ? '+' : ''}${value}${last && scale.unit ? ` ${scale.unit}` : ''}`

/** A heat scale as a bar of its colours, its stops under it and what its ends mean, from (x, y). */
function scaleSvg(
  scale: HeatScale,
  x: number,
  y: number,
  w: number,
  k: number,
) {
  const first = scale.stops[0]?.[0] ?? 0
  const last = scale.stops[scale.stops.length - 1]?.[0] ?? 1
  const at = (value: number) => x + ((value - first) / (last - first)) * w
  const cell = w / BAR_STEPS
  const bar = Array.from({ length: BAR_STEPS }, (_, i) =>
    svgRect(x + i * cell, y, cell + 0.5, 14 * k, {
      fill: rampColor(
        scale.stops,
        first + ((i + 0.5) / BAR_STEPS) * (last - first),
      ),
    }),
  )
  const text = (s: string, px: number, py: number, anchor: string) =>
    svgText(
      s,
      { x: px, y: py },
      { 'font-size': 11 * k, fill: INK, 'text-anchor': anchor },
    )
  const anchorOf = (i: number) =>
    i === 0 ? 'start' : i === scale.stops.length - 1 ? 'end' : 'middle'
  return [
    ...bar,
    svgRect(x, y, w, 14 * k, {
      fill: 'none',
      stroke: INK,
      'stroke-opacity': 0.4,
    }),
    ...scale.stops.map(([value], i) =>
      text(
        tick(value, scale, i === scale.stops.length - 1),
        at(value),
        y + 28 * k,
        anchorOf(i),
      ),
    ),
    text(scale.low, x, y + 44 * k, 'start'),
    text(scale.high, x + w, y + 44 * k, 'end'),
    ...(scale.mid ? [text(scale.mid, x + w / 2, y + 44 * k, 'middle')] : []),
  ].join('')
}

/** Each key's line style (solid or dashed, in its colour) and its name, one per row, from (x, y). */
function keysSvg(
  keys: NonNullable<OverlayLegend['keys']>,
  x: number,
  y: number,
  k: number,
) {
  return keys
    .map((key, i) => {
      const row = y + i * 20 * k + 7 * k
      return (
        svgLine(
          { x, y: row },
          { x: x + 36 * k, y: row },
          {
            stroke: key.color,
            'stroke-width': 2.5 * k,
            'stroke-dasharray': key.dashed ? `${9 * k} ${5 * k}` : undefined,
          },
        ) +
        svgText(
          key.label,
          { x: x + 46 * k, y: row + 4 * k },
          { 'font-size': 12 * k, fill: INK },
        )
      )
    })
    .join('')
}

/** The overlay's legend in a white box at the top left: its title, then its heat scale or its line key. */
export function legendSvg(legend: OverlayLegend, k: number): string {
  const pad = 12 * k
  const titleSize = 13 * k
  const keyRows = legend.keys?.length ?? 0
  const inner = Math.max(240 * k, textWidth(legend.title, titleSize))
  const body = legend.scale ? 50 * k : keyRows * 20 * k
  const x = 12 * k
  const y = 12 * k
  return (
    svgRect(x, y, inner + 2 * pad, pad * 2 + titleSize + 10 * k + body, {
      rx: 6 * k,
      fill: '#ffffff',
      'fill-opacity': 0.94,
      stroke: '#c1c9d2',
    }) +
    svgText(
      legend.title,
      { x: x + pad, y: y + pad + titleSize * 0.85 },
      {
        'font-size': titleSize,
        'font-weight': 600,
        fill: INK,
      },
    ) +
    (legend.scale
      ? scaleSvg(legend.scale, x + pad, y + pad + titleSize + 10 * k, inner, k)
      : keysSvg(legend.keys ?? [], x + pad, y + pad + titleSize + 10 * k, k))
  )
}
