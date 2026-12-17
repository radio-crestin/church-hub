import { Camera, Crosshair, Flag } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import { LANES, type Lane } from '../../utils/changeLane'

/** How far back the Timeline shows. */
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
}

const chip = (on: boolean) =>
  `h-8 rounded-lg px-2.5 text-xs transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 ${
    on ? 'bg-selected text-fg' : 'text-fg-label hover:bg-hover hover:text-fg'
  }`

/**
 * Capture and Mark, then the filters: which lanes (who made the changes),
 * only the selected strip's, and how far back.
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
}: TimelineToolbarProps) {
  const { t } = useTranslation('mixing')
  const rangeId = useId()

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {canControl && (
        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={!isConnected || isCapturing}
            onClick={onCapture}
            title={t('timeline.captureHint')}
            data-testid="mixing-timeline-capture"
            className="max-md:h-11"
          >
            <Camera className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            {t('timeline.capture')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onMark}
            title={t('timeline.markHint')}
            data-testid="mixing-timeline-mark"
            className="max-md:h-11"
          >
            <Flag className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            {t('timeline.mark')}
          </Button>
        </div>
      )}
      <fieldset className="flex flex-wrap items-center gap-0.5">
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
      </fieldset>
      <button
        type="button"
        aria-pressed={onlySelected}
        disabled={!selectedName}
        onClick={() => onOnlySelected(!onlySelected)}
        data-testid="mixing-timeline-only-selected"
        className={`${chip(onlySelected)} inline-flex items-center gap-1.5 disabled:opacity-40`}
      >
        <Crosshair
          className="h-3.5 w-3.5"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        {selectedName
          ? t('timeline.onlyStrip', { name: selectedName })
          : t('timeline.onlySelected')}
      </button>
      <div className="ml-auto flex items-center gap-2">
        <label htmlFor={rangeId} className="text-xs text-fg-hint">
          {t('timeline.rangeLabel')}
        </label>
        <div className="w-32">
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
  )
}
