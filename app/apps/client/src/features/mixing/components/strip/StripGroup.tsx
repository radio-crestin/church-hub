import { ChevronDown, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { ChannelStrip, type StripSize } from './ChannelStrip'
import { useMixingSafety } from '../../hooks/useMixingSafety'
import { useMixSelection } from '../../hooks/useMixSelection'
import type { MixStrip, MixValue } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'
import { stripTarget } from '../../utils/stripTarget'

interface StripGroupProps {
  /** Keeps its folded state on this device; no key: it never folds. */
  foldKey?: string
  label: string
  strips: MixStrip[]
  size: StripSize
  disabled?: boolean
  onWrite: (value: MixValue, end?: boolean) => void
  /** A DCA's name and colour are edited from its strip (the Mixer view). */
  onEditStrip?: (strip: MixStrip) => void
  /** A DCA's member strips, for its meter. */
  dcaMembers?: ReadonlyMap<number, readonly string[]>
}

/** Strips side by side under their group's name; a group folds to a narrow column, like a group track. */
export function StripGroup({
  foldKey,
  label,
  strips,
  size,
  disabled,
  onWrite,
  onEditStrip,
  dcaMembers,
}: StripGroupProps) {
  const { t } = useTranslation('mixing')
  const [folded, setFolded] = usePersistedBoolean(
    `mixing-fold-${foldKey ?? 'none'}`,
    false,
  )
  const { selectedKey, select } = useMixSelection()
  const { data: safety } = useMixingSafety()
  const isFolded = foldKey !== undefined && folded

  if (isFolded) {
    return (
      <button
        type="button"
        aria-expanded={false}
        aria-label={t('mixer.unfold', { group: label })}
        onClick={() => setFolded(false)}
        data-testid={`mixing-group-${foldKey}`}
        data-folded="true"
        className="flex w-11 shrink-0 flex-col items-center gap-2 rounded-lg border border-line bg-panel py-2 text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <ChevronRight
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4"
        />
        <span className="text-sm font-medium [writing-mode:vertical-rl]">
          {label}
        </span>
        <span className="text-xs tabular-nums text-fg-hint">
          {strips.length}
        </span>
      </button>
    )
  }

  return (
    <section
      aria-label={label}
      data-testid={foldKey ? `mixing-group-${foldKey}` : undefined}
      className="flex min-h-0 shrink-0 flex-col gap-1"
    >
      {foldKey !== undefined && (
        <button
          type="button"
          aria-expanded={true}
          aria-label={t('mixer.fold', { group: label })}
          onClick={() => setFolded(true)}
          className="flex h-7 items-center gap-1 self-start rounded-md px-1 text-xs font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus pointer-coarse:h-11"
        >
          <ChevronDown
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-3.5 w-3.5"
          />
          {label}
          <span className="tabular-nums text-fg-hint">{strips.length}</span>
        </button>
      )}
      <div className="flex min-h-0 flex-1 gap-1.5">
        {strips.map((strip) => (
          <ChannelStrip
            key={strip.id}
            strip={strip}
            size={size}
            selected={selectedKey === mixTargetKey(stripTarget(strip))}
            isPreacher={
              strip.kind === 'channel' &&
              strip.number === safety?.preacherChannel
            }
            disabled={disabled}
            onSelect={select}
            onWrite={onWrite}
            onEdit={strip.kind === 'dca' ? onEditStrip : undefined}
            meterMembers={
              strip.kind === 'dca' ? dcaMembers?.get(strip.number) : undefined
            }
          />
        ))}
      </div>
    </section>
  )
}
