import { useTranslation } from 'react-i18next'

import { EqCurveLegend } from './EqCurveLegend'
import {
  bandGainDb,
  bandHasGain,
  eqResponse,
  logFrequencies,
} from '../../utils/eqResponse'
import type { EqBandUi, EqCurveUi } from '../types'
import { eqBandText } from '../utils/eqBandText'
import { eqBandToConsole } from '../utils/eqBandToConsole'

interface EqCurveViewProps {
  ui: EqCurveUi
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

function curvePath(bands: EqBandUi[]): string {
  const response = eqResponse(bands.map(eqBandToConsole), FREQS)
  return FREQS.map(
    (f, i) =>
      `${i === 0 ? 'M' : 'L'}${toX(f).toFixed(1)} ${toY(response[i] ?? 0).toFixed(1)}`,
  ).join(' ')
}

/**
 * An EQ an agent shows, read-only, in the look of the mixer's EQ curve:
 * the bands' curve over the grid, the curve as it is now dashed behind it,
 * and the bands in words under it.
 */
export function EqCurveView({ ui }: EqCurveViewProps) {
  const { t, i18n } = useTranslation('questionUi')
  const texts = ui.bands.map((band) => eqBandText(band, t, i18n.language))
  const half = ui.bands.length / 2

  return (
    <div data-testid="question-ui-eq-curve" className="flex flex-col gap-2">
      {ui.label && <p className="text-sm font-medium text-fg">{ui.label}</p>}
      <div className="max-w-md rounded-lg bg-field">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={t('eq.aria', { bands: texts.join(', ') })}
          className="block w-full select-none"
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
              className="fill-fg-hint tabular-nums"
            >
              {text}
            </text>
          ))}
          {[12, -12].map((db) => (
            <text
              key={db}
              x={4}
              y={toY(db) + (db > 0 ? 12 : -4)}
              fontSize="12"
              className="fill-fg-hint tabular-nums"
            >
              {db > 0 ? `+${db}` : `−${-db}`}
            </text>
          ))}
          {ui.before && ui.before.length > 0 && (
            <path
              d={curvePath(ui.before)}
              fill="none"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              strokeLinejoin="round"
              className="stroke-fg-hint"
            />
          )}
          <path
            d={curvePath(ui.bands)}
            fill="none"
            strokeWidth="1.5"
            strokeLinejoin="round"
            className="stroke-fg"
          />
          {ui.bands.map((band, index) => {
            const drawn = eqBandToConsole(band)
            return (
              <circle
                key={`${band.type}-${band.f}-${index}`}
                cx={toX(band.f)}
                cy={toY(
                  bandHasGain(drawn.type)
                    ? band.g
                    : bandGainDb(drawn, band.f, index < half),
                )}
                r={4}
                strokeWidth="1.5"
                className="fill-raised stroke-fg"
              />
            )
          })}
        </svg>
      </div>
      {ui.before && ui.before.length > 0 && <EqCurveLegend />}
      <ul className="flex flex-col gap-0.5 text-xs text-fg-body tabular-nums">
        {texts.map((text, index) => (
          <li key={`${text}-${index}`}>{text}</li>
        ))}
      </ul>
    </div>
  )
}
