import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SoloButton } from './SoloButton'
import { Fader } from '../../components/strip/Fader'
import { FaderLevel } from '../../components/strip/FaderLevel'
import { PanKnob } from '../../components/strip/PanKnob'
import { LevelMeter } from '../../meters/components/LevelMeter'

interface DeskStripProps {
  name: string
  /** Under the name: a channel's USB input, a bus's kind. */
  detail: string
  selected: boolean
  onSelect: () => void
  meterId: string
  stereo?: boolean
  faderDb: number
  onFader: (db: number, end: boolean) => void
  /** −1 left to 1 right; none for a bus. */
  pan?: number
  onPan?: (pan: number, end: boolean) => void
  soloed: boolean
  onSolo: () => void
  disabled: boolean
  /** Solo needs the mix running. */
  canSolo: boolean
  /** Between the name and the fader: a channel's follow chip and insert dots. */
  children?: ReactNode
  testId: string
}

/** One strip of the broadcast desk, like a console's: select it by its name, its level meter, fader, pan and solo. */
export function DeskStrip({
  name,
  detail,
  selected,
  onSelect,
  meterId,
  stereo,
  faderDb,
  onFader,
  pan,
  onPan,
  soloed,
  onSolo,
  disabled,
  canSolo,
  children,
  testId,
}: DeskStripProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      data-testid={testId}
      data-selected={selected}
      className={`flex w-[88px] shrink-0 flex-col gap-1.5 rounded-lg border p-1.5 ${
        selected ? 'border-line-strong bg-selected' : 'border-line bg-panel'
      }`}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={t('strip.select', { name })}
        onClick={onSelect}
        data-testid={`${testId}-select`}
        className="-m-0.5 min-w-0 rounded-md p-0.5 text-left pointer-coarse:min-h-11 hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <span
          className="block truncate text-xs font-semibold text-fg"
          data-tooltip={name}
        >
          {name}
        </span>
        <span className="block truncate text-[11px] text-fg-hint">
          {detail}
        </span>
      </button>
      {pan !== undefined && onPan && (
        <PanKnob
          pan={pan * 100}
          name={name}
          disabled={disabled}
          onChange={(value, end) => onPan(value / 100, end)}
          testId={`${testId}-pan`}
        />
      )}
      {children}
      <FaderLevel level={faderDb} name={name} />
      {/* Shorter on a small laptop, whose screen holds the strips whole then. */}
      <div className="flex min-h-56 flex-1 justify-center gap-1.5 [@media(min-width:64rem)_and_(max-height:50rem)]:min-h-42">
        <LevelMeter
          stripId={meterId}
          stereo={stereo}
          className={`h-full ${stereo ? 'w-3' : 'w-1.5'}`}
        />
        <Fader
          level={faderDb}
          label={t('strip.faderLabel', { name })}
          disabled={disabled}
          onChange={onFader}
          testId={`${testId}-fader`}
        />
      </div>
      <SoloButton
        soloed={soloed}
        name={name}
        disabled={!canSolo}
        onToggle={onSolo}
        testId={`${testId}-solo`}
      />
    </div>
  )
}
