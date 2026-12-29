import { ChevronDown, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePersistedBoolean } from '~/hooks/usePersistedBoolean'
import { ChannelStrip, type StripSize } from './ChannelStrip'
import { useMixSelection } from '../../hooks/useMixSelection'
import { useOpenStrip } from '../../hooks/useOpenStrip'
import type { MixStrip, MixValue } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'
import { stripTarget } from '../../utils/stripTarget'

interface StripGroupProps {
  groupKey: string
  /** Folds from its name, and stays folded on this device; else its name alone. */
  folds: boolean
  /** Null where the desk's tab says it already. */
  label: string | null
  strips: MixStrip[]
  size: StripSize
  disabled?: boolean
  onWrite: (value: MixValue, end?: boolean) => void
  /** A DCA's name and colour are edited from its strip (the Mixer view). */
  onEditStrip?: (strip: MixStrip) => void
  /** A DCA's button that shows only its channels (the Mixer view). */
  onSpill?: (dca: number) => void
  /** The DCA whose channels are shown alone. */
  spilled?: number | null
  /** The console reports DCA levels: the DCA strips show a meter. */
  showsDcaMeters?: boolean
}

/** Strips side by side under their group's name; where it folds, to a narrow column, like a group track. */
export function StripGroup({
  groupKey,
  folds,
  label,
  strips,
  size,
  disabled,
  onWrite,
  onEditStrip,
  onSpill,
  spilled,
  showsDcaMeters,
}: StripGroupProps) {
  const { t } = useTranslation('mixing')
  const [folded, setFolded] = usePersistedBoolean(
    `mixing-fold-${groupKey}`,
    false,
  )
  const { selectedKey } = useMixSelection()
  const openStrip = useOpenStrip()

  if (folds && folded) {
    return (
      <button
        type="button"
        aria-expanded={false}
        aria-label={t('mixer.unfold', { group: label })}
        onClick={() => setFolded(false)}
        data-testid={`mixing-group-${groupKey}`}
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
      aria-label={label ?? undefined}
      data-testid={`mixing-group-${groupKey}`}
      className="flex min-h-0 shrink-0 flex-col gap-1"
    >
      {!folds && label && (
        <h3 className="flex h-7 items-center gap-1 px-1 text-xs font-medium text-fg-label">
          {label}
          <span className="tabular-nums text-fg-hint">{strips.length}</span>
        </h3>
      )}
      {folds && (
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
            disabled={disabled}
            onSelect={openStrip}
            onWrite={onWrite}
            onEdit={strip.kind === 'dca' ? onEditStrip : undefined}
            onSpill={strip.kind === 'dca' ? onSpill : undefined}
            isSpilled={strip.kind === 'dca' && spilled === strip.number}
            showsDcaMeter={strip.kind === 'dca' && showsDcaMeters}
          />
        ))}
      </div>
    </section>
  )
}
