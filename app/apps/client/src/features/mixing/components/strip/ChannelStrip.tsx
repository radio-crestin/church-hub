import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { Fader } from './Fader'
import { HeldMark } from './HeldMark'
import { MuteButton } from './MuteButton'
import type { MixStrip, MixValue } from '../../types'
import { formatDb } from '../../utils/formatDb'
import { stripNumberLabel } from '../../utils/stripNumberLabel'
import { stripTarget } from '../../utils/stripTarget'
import { OverrideDot } from '../inspector/OverrideDot'

/** How the edited scene sets this strip (the Mixer tab). */
export interface StripMarks {
  /** The scene changes its fader, its mute. */
  level: boolean
  on: boolean
  /** How many of its settings the scene changes, beyond the fader and mute too. */
  count: number
  /** Its fader is set by no mix: the console's own value, shown quieter. */
  levelFromConsole: boolean
  /** "Changed in Sermon", for screen readers. */
  changedLabel: string
}

interface ChannelStripProps {
  strip: MixStrip
  /** Faders and mutes are frozen: no control permission, or the mixer isn't answering. */
  disabled?: boolean
  onWrite: (value: MixValue) => void
  marks?: StripMarks
  /** Opens the strip's every setting. */
  onOpen?: () => void
  /** Wider, for a phone's swipe between strips. */
  isWide?: boolean
}

/** One console strip: its name, level in dB, whether it is held by hand, fader and mute. */
export const ChannelStrip = memo(function ChannelStrip({
  strip,
  disabled,
  onWrite,
  marks,
  onOpen,
  isWide,
}: ChannelStripProps) {
  const { t } = useTranslation('mixing')
  const place = stripNumberLabel(strip, t)
  const name = strip.name || place
  const target = stripTarget(strip)
  const nameLines = (
    <>
      <span className="block truncate text-sm font-medium text-fg">{name}</span>
      <span className="block truncate text-xs text-fg-hint">
        {marks && marks.count > 0
          ? t('scenes.changedCount', { count: marks.count })
          : place === name
            ? ' '
            : place}
      </span>
    </>
  )

  return (
    <div
      data-testid={`mixing-strip-${strip.id}`}
      data-muted={!strip.on}
      data-changed={marks?.count || undefined}
      className={`flex shrink-0 snap-start flex-col gap-2 rounded-lg border border-line bg-panel p-2 ${isWide ? 'w-[104px]' : 'w-[84px]'}`}
    >
      {onOpen ? (
        <button
          type="button"
          title={name}
          aria-label={t('inspector.open', { name })}
          onClick={onOpen}
          data-testid={`mixing-strip-${strip.id}-open`}
          className="-m-1 min-h-11 min-w-0 rounded-md p-1 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          {nameLines}
        </button>
      ) : (
        <p className="min-w-0" title={name}>
          {nameLines}
        </p>
      )}
      <p
        data-testid={`mixing-strip-${strip.id}-level`}
        className={`flex items-center gap-1.5 text-xs tabular-nums ${marks?.levelFromConsole ? 'text-fg-hint' : 'text-fg-label'}`}
      >
        {formatDb(strip.level)} dB
        {marks?.level && (
          <OverrideDot
            label={marks.changedLabel}
            testId={`mixing-strip-${strip.id}-level-changed`}
          />
        )}
      </p>
      <HeldMark strip={strip} name={name} canResume={!disabled} />
      <div className="flex min-h-0 flex-1 justify-center">
        <Fader
          level={strip.level}
          label={t('strip.faderLabel', { name })}
          disabled={disabled}
          onChange={(value) => onWrite({ target, param: 'level', value })}
          testId={`mixing-strip-${strip.id}-fader`}
        />
      </div>
      <div className="relative">
        <MuteButton
          muted={!strip.on}
          stripName={name}
          disabled={disabled}
          onToggle={() => onWrite({ target, param: 'on', value: !strip.on })}
          testId={`mixing-strip-${strip.id}-mute`}
        />
        {marks?.on && (
          <span className="pointer-events-none absolute -right-0.5 -top-0.5">
            <OverrideDot
              label={marks.changedLabel}
              testId={`mixing-strip-${strip.id}-mute-changed`}
            />
          </span>
        )}
      </div>
    </div>
  )
})
