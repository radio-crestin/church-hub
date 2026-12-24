import { Camera, Crosshair, Flag } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import { LANES, type Lane } from '../../utils/changeLane'

/** How far back the Changes view shows. */
export const RANGES = ['15m', '1h', '3h', '24h'] as const
export type TimelineRange = (typeof RANGES)[number]
export const RANGE_MS: Record<TimelineRange, number> = {
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  '3h': 3 * 60 * 60_000,
  '24h': 24 * 60 * 60_000,
}

interface TimelineToolbarProps {
  lanes: Set<Lane>
  onToggleLane: (lane: Lane) => void
  onlySelected: boolean
  onOnlySelected: (on: boolean) => void
  selectedName: string | null
  range: TimelineRange
  onRange: (range: TimelineRange) => void
  canControl: boolean
  isConnected: boolean
  isCapturing: boolean
  onCapture: () => void
  onMark: () => void
  /** Which mixer's changes (MixerFilter); none with a single console. */
  mixerFilter?: ReactNode
}

const chip = (on: boolean) =>
  `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 ${
    on
      ? 'border-transparent bg-selected text-fg'
      : 'border-line text-fg-hint hover:bg-hover hover:text-fg'
  }`

/**
 * Two rows: Capture and Mark with how far back on the right, then the
 * filters, which lanes (who made the changes) and only the selected strip's.
 * On a phone the filters scroll sideways in one row.
 */
export function TimelineToolbar({
  lanes,
  onToggleLane,
  onlySelected,
  onOnlySelected,
  selectedName,
  range,
  onRange,
  canControl,
  isConnected,
  isCapturing,
  onCapture,
  onMark,
  mixerFilter,
}: TimelineToolbarProps) {
  const { t } = useTranslation('mixing')
  const rangeId = useId()

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {canControl && (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={!isConnected || isCapturing}
              onClick={onCapture}
              data-tooltip={t('timeline.captureHint')}
              data-testid="mixing-timeline-capture"
              className="max-md:h-11"
            >
              <Camera
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              {t('timeline.capture')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onMark}
              data-tooltip={t('timeline.markHint')}
              data-testid="mixing-timeline-mark"
              className="max-md:h-11"
            >
              <Flag className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              {t('timeline.mark')}
            </Button>
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {mixerFilter}
          <label htmlFor={rangeId} className="text-xs text-fg-hint">
            {t('timeline.rangeLabel')}
          </label>
          <div className="w-40">
            <NativeSelect
              id={rangeId}
              value={range}
              options={RANGES.map((value) => ({
                value,
                label: t(`timeline.range.${value}`),
              }))}
              onChange={onRange}
              testId="mixing-timeline-range"
            />
          </div>
        </div>
      </div>
      <fieldset className="-mx-1 flex items-center gap-1.5 px-1 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap">
        <legend className="sr-only">{t('timeline.lanesLabel')}</legend>
        {LANES.map((lane) => (
          <button
            key={lane}
            type="button"
            aria-pressed={lanes.has(lane)}
            onClick={() => onToggleLane(lane)}
            data-testid={`mixing-timeline-lane-toggle-${lane}`}
            className={chip(lanes.has(lane))}
          >
            {t(`timeline.lane.${lane}`)}
          </button>
        ))}
        {selectedName && (
          <button
            type="button"
            aria-pressed={onlySelected}
            onClick={() => onOnlySelected(!onlySelected)}
            data-testid="mixing-timeline-only-selected"
            className={`${chip(onlySelected)} md:ml-2`}
          >
            <Crosshair
              className="h-3.5 w-3.5"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            {t('timeline.onlyStrip', { name: selectedName })}
          </button>
        )}
      </fieldset>
    </div>
  )
}
