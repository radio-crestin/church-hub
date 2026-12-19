import { useTranslation } from 'react-i18next'

import type { LevelTargetUi } from '../types'
import { formatQuantity } from '../utils/formatQuantity'

interface LevelTargetViewProps {
  ui: LevelTargetUi
}

/**
 * Where a level should sit and where it is now: a scale from scaleMin to
 * scaleMax with the target range shaded, and the level now as a marker, in
 * `ok` inside the range and `warning` outside it (the `ok` green is too light
 * for text, so its number stays `text`), said in words under it.
 */
export function LevelTargetView({ ui }: LevelTargetViewProps) {
  const { t, i18n } = useTranslation('questionUi')
  const format = (value: number, unit: string = ui.unit) =>
    formatQuantity(value, unit, i18n.language)
  const at = (value: number) =>
    Math.max(
      0,
      Math.min(1, (value - ui.scaleMin) / (ui.scaleMax - ui.scaleMin)),
    ) * 100
  const value = ui.value
  const inRange = value === undefined || (value >= ui.min && value <= ui.max)
  const range = t('level.range', {
    min: format(ui.min, ''),
    max: format(ui.max),
  })
  // How far off: in LU for loudness, in dB for the rest.
  const stepUnit = ui.unit === 'LUFS' ? 'LU' : 'dB'
  const status =
    value === undefined
      ? null
      : value > ui.max
        ? t('level.over', { by: format(value - ui.max, stepUnit) })
        : value < ui.min
          ? t('level.under', { by: format(ui.min - value, stepUnit) })
          : t('level.onTarget')
  const rangeLeft = at(ui.min)
  const rangeRight = at(ui.max)
  // A narrow range gets one label, so its two never overlap.
  const edges =
    rangeRight - rangeLeft < 12
      ? [
          {
            key: 'range',
            at: (rangeLeft + rangeRight) / 2,
            text: `${format(ui.min, '')}…${format(ui.max, '')}`,
          },
        ]
      : [
          { key: 'min', at: rangeLeft, text: format(ui.min, '') },
          { key: 'max', at: rangeRight, text: format(ui.max, '') },
        ]
  // The scale's ends are labelled where the range's labels leave room.
  const showStart = rangeLeft > 14
  const showEnd = rangeRight < 86

  return (
    <div data-testid="question-ui-level-target" className="flex flex-col gap-2">
      <p className="text-sm font-medium text-fg">{ui.label}</p>
      <div className="relative px-1 pt-5 pb-5" aria-hidden="true">
        <div className="relative h-3 rounded-sm bg-field ring-1 ring-line ring-inset">
          <div
            className="absolute inset-y-0 rounded-sm bg-fg-hint/30"
            style={{
              left: `${rangeLeft}%`,
              width: `${Math.max(rangeRight - rangeLeft, 0.5)}%`,
            }}
          />
          {value !== undefined && (
            <div
              className={`absolute -inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full ${inRange ? 'bg-ok' : 'bg-warning'}`}
              style={{ left: `${at(value)}%` }}
            />
          )}
        </div>
        {value !== undefined && (
          <span
            className={`absolute top-0 -translate-x-1/2 text-xs font-medium whitespace-nowrap tabular-nums ${inRange ? 'text-fg' : 'text-warning'}`}
            style={{
              left: `clamp(1.5rem, ${at(value)}%, calc(100% - 1.5rem))`,
            }}
          >
            {format(value, '')}
          </span>
        )}
        {edges.map((edge) => (
          <span
            key={edge.key}
            className="absolute bottom-0 -translate-x-1/2 text-xs whitespace-nowrap text-fg-label tabular-nums"
            style={{ left: `clamp(1.5rem, ${edge.at}%, calc(100% - 1.5rem))` }}
          >
            {edge.text}
          </span>
        ))}
        {showStart && (
          <span className="absolute bottom-0 left-1 text-xs text-fg-hint tabular-nums">
            {format(ui.scaleMin, '')}
          </span>
        )}
        {showEnd && (
          <span className="absolute right-1 bottom-0 text-xs text-fg-hint tabular-nums">
            {format(ui.scaleMax, '')}
          </span>
        )}
      </div>
      <p className="text-xs text-fg-label tabular-nums">
        {value === undefined
          ? t('level.targetOnly', { range })
          : t('level.now', { value: format(value), range })}
        {status && (
          <span className={inRange ? 'text-fg-body' : 'text-warning'}>
            {' '}
            · {status}
          </span>
        )}
      </p>
    </div>
  )
}
