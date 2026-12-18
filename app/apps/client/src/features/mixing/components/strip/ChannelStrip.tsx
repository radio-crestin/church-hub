import { Lock, Pencil } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { Fader } from './Fader'
import { HeldMark } from './HeldMark'
import { ListenButton } from './ListenButton'
import { MuteButton } from './MuteButton'
import { PanKnob } from './PanKnob'
import { StripChain } from './StripChain'
import { StripNoteMark } from '../../agents/components/notes/StripNoteMark'
import { useMapHighlight } from '../../agents/hooks/useMapHighlight'
import { isStripMapped } from '../../agents/utils/isStripMapped'
import { StripMeters } from '../../meters/components/StripMeters'
import type { MixStrip, MixValue, StripTarget } from '../../types'
import { formatDb } from '../../utils/formatDb'
import { mixTargetKey } from '../../utils/mixValueKey'
import { stripNumberLabel } from '../../utils/stripNumberLabel'
import { stripTarget } from '../../utils/stripTarget'

/** Compact: name, mute, fader. Standard adds pan and the DCAs it is in. Tall adds the EQ curve and each device's on/off. */
export type StripSize = 'compact' | 'standard' | 'tall'

interface ChannelStripProps {
  strip: MixStrip
  size: StripSize
  selected: boolean
  /** The preacher's channel: automation never mutes or lowers it. */
  isPreacher?: boolean
  /** Faders and mutes are frozen: no control permission, or the mixer isn't answering. */
  disabled?: boolean
  onSelect: (target: StripTarget) => void
  /** `end` marks a drag's moves (false) and last value (true): one change. */
  onWrite: (value: MixValue, end?: boolean) => void
  /** A DCA's name and colour can be edited here (the Mixer view). */
  onEdit?: (strip: MixStrip) => void
  /** A DCA's member strips: its meter shows their loudest. */
  meterMembers?: readonly string[]
}

const WIDTH: Record<StripSize, string> = {
  compact: 'w-16',
  standard: 'w-[72px]',
  tall: 'w-[88px]',
}

/** One console strip: select it by its name; its level, pan, fader and mute. */
export const ChannelStrip = memo(function ChannelStrip({
  strip,
  size,
  selected,
  isPreacher,
  disabled,
  onSelect,
  onWrite,
  onEdit,
  meterMembers,
}: ChannelStripProps) {
  const { t } = useTranslation('mixing')
  const place = stripNumberLabel(strip, t)
  const name = strip.name || place
  const target = stripTarget(strip)
  const showsPan = size !== 'compact' && strip.pan !== null
  // Map mode: an agent is about to touch this strip.
  const stripKey = mixTargetKey(target)
  const mapped = isStripMapped(useMapHighlight(), stripKey)

  return (
    <div
      data-testid={`mixing-strip-${strip.id}`}
      data-muted={!strip.on}
      data-selected={selected}
      data-mapped={mapped}
      className={`flex shrink-0 flex-col gap-1.5 rounded-lg border p-1.5 ${WIDTH[size]} ${
        selected ? 'border-line-strong bg-selected' : 'border-line bg-panel'
      } ${mapped ? 'outline-dashed outline-2 outline-offset-2 outline-line-strong' : ''}`}
    >
      <button
        type="button"
        data-strip-select=""
        aria-pressed={selected}
        aria-label={t('strip.select', { name })}
        onClick={() => onSelect(target)}
        data-testid={`mixing-strip-${strip.id}-select`}
        className="-m-0.5 min-w-0 rounded-md p-0.5 text-left pointer-coarse:min-h-11 hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <span className="flex items-center gap-1">
          <span
            className="min-w-0 flex-1 truncate text-xs font-semibold text-fg"
            title={name}
          >
            {name}
          </span>
          {isPreacher && (
            <Lock
              role="img"
              aria-label={t('strip.preacher')}
              strokeWidth={1.75}
              className="h-3.5 w-3.5 shrink-0 text-fg-label"
            />
          )}
        </span>
        <span className="flex items-center gap-1">
          <span className="min-w-0 flex-1 truncate text-[11px] text-fg-hint">
            {place === name ? ' ' : place}
          </span>
          <StripNoteMark stripKey={stripKey} />
        </span>
      </button>
      {onEdit && (
        <button
          type="button"
          aria-label={t('mixer.dca.edit', { name })}
          disabled={disabled}
          onClick={() => onEdit(strip)}
          data-testid={`mixing-strip-${strip.id}-edit`}
          className="flex h-7 w-full items-center justify-center gap-1 rounded-md bg-field text-xs text-fg-label transition-colors pointer-coarse:h-11 enabled:hover:bg-hover enabled:hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Pencil strokeWidth={2} className="h-3 w-3" />
          {t('mixer.dca.editShort')}
        </button>
      )}
      {showsPan && (
        <PanKnob
          pan={strip.pan ?? 0}
          name={name}
          disabled={disabled}
          onChange={(value, end) =>
            onWrite({ target, param: 'mix/pan', value }, end)
          }
          testId={`mixing-strip-${strip.id}-pan`}
        />
      )}
      {size === 'tall' && strip.kind !== 'dca' && (
        <StripChain
          strip={strip}
          name={name}
          disabled={disabled}
          onWrite={onWrite}
        />
      )}
      {size !== 'compact' && (
        <p
          className="truncate text-center text-[11px] text-fg-hint"
          data-testid={`mixing-strip-${strip.id}-dcas`}
        >
          {strip.dcas.length > 0
            ? strip.dcas
                .map((dca) => t('strip.dca', { number: dca }))
                .join(', ')
            : ' '}
        </p>
      )}
      <p
        data-testid={`mixing-strip-${strip.id}-level`}
        className="whitespace-nowrap rounded-md bg-field py-0.5 text-center text-xs tabular-nums tracking-tight text-fg"
      >
        {formatDb(strip.level)} dB
      </p>
      <HeldMark strip={strip} name={name} canResume={!disabled} />
      <div
        className={`flex flex-1 justify-center gap-1.5 ${size === 'tall' ? 'min-h-72' : 'min-h-0'}`}
      >
        {strip.kind !== 'dca' ? (
          <StripMeters
            stripId={strip.id}
            name={name}
            stereo={strip.kind === 'main'}
            showsReduction={size !== 'compact' && strip.kind === 'channel'}
          />
        ) : (
          meterMembers &&
          meterMembers.length > 0 && (
            <StripMeters
              stripId={strip.id}
              name={name}
              members={meterMembers}
            />
          )
        )}
        <Fader
          level={strip.level}
          label={t('strip.faderLabel', { name })}
          disabled={disabled}
          onChange={(value, end) =>
            onWrite({ target, param: 'level', value }, end)
          }
          testId={`mixing-strip-${strip.id}-fader`}
        />
      </div>
      {size !== 'compact' && (
        <ListenButton stripId={strip.id} stripName={name} disabled={disabled} />
      )}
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
