import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { Fader } from './Fader'
import { HeldMark } from './HeldMark'
import { MuteButton } from './MuteButton'
import type { MixStrip, MixValue } from '../../types'
import { formatDb } from '../../utils/formatDb'
import { stripNumberLabel } from '../../utils/stripNumberLabel'
import { stripTarget } from '../../utils/stripTarget'

interface ChannelStripProps {
  strip: MixStrip
  /** Faders and mutes are frozen: no control permission, or the mixer isn't answering. */
  disabled?: boolean
  onWrite: (value: MixValue) => void
}

/** One console strip: its name, level in dB, whether it is held by hand, fader and mute. */
export const ChannelStrip = memo(function ChannelStrip({
  strip,
  disabled,
  onWrite,
}: ChannelStripProps) {
  const { t } = useTranslation('mixing')
  const place = stripNumberLabel(strip, t)
  const name = strip.name || place
  const target = stripTarget(strip)

  return (
    <div
      data-testid={`mixing-strip-${strip.id}`}
      data-muted={!strip.on}
      className="flex w-[84px] shrink-0 flex-col gap-2 rounded-lg border border-line bg-panel p-2"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-fg" title={name}>
          {name}
        </p>
        <p className="truncate text-xs text-fg-hint">
          {place === name ? '\u00a0' : place}
        </p>
      </div>
      <p
        data-testid={`mixing-strip-${strip.id}-level`}
        className="text-xs tabular-nums text-fg-label"
      >
        {formatDb(strip.level)} dB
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
      <MuteButton
        muted={!strip.on}
        stripName={name}
        disabled={disabled}
        onToggle={() => onWrite({ target, param: 'on', value: !strip.on })}
        testId={`mixing-strip-${strip.id}-mute`}
      />
    </div>
  )
})
