import { useTranslation } from 'react-i18next'

import { useLayerLabel } from '../../hooks/useLayerLabel'
import type { LayerRef, LayerValue } from '../../types'
import { layerSummary } from '../../utils/layerSummary'
import { sameLayer } from '../../utils/sameLayer'

interface LayerRowProps {
  layer: LayerRef
  /** Null: the default mix isn't saved yet. */
  values: LayerValue[] | null
  orphaned?: boolean
  isWinning: boolean
  selected: LayerRef | null
  /** The browser's search, lower-case; a row that doesn't match hides. */
  query: string
  onSelect: (layer: LayerRef) => void
}

/** One mix in the browser: its name, what it sets, and "Now" while it is in charge. */
export function LayerRow({
  layer,
  values,
  orphaned,
  isWinning,
  selected,
  query,
  onSelect,
}: LayerRowProps) {
  const { t } = useTranslation('mixing')
  const label = useLayerLabel(layer)
  if (query && !label.toLocaleLowerCase().includes(query)) return null
  const isSelected = sameLayer(layer, selected)

  return (
    <li>
      <button
        type="button"
        aria-current={isSelected || undefined}
        onClick={() => onSelect(layer)}
        data-testid={`mixing-layer-${layer.scope}-${layer.key}`}
        className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
          isSelected ? 'bg-selected text-fg' : 'text-fg-body hover:bg-hover'
        }`}
      >
        <span className="min-w-0 flex-1 py-1.5">
          <span className="block truncate">{label}</span>
          <span className="block truncate text-xs tabular-nums text-fg-hint">
            {orphaned && `${t(`mixes.orphaned.${layer.scope}`)} · `}
            {values === null ? t('mixes.notSet') : layerSummary(values, t)}
          </span>
        </span>
        {isWinning && (
          <span className="shrink-0 text-xs font-medium text-fg">
            {t('mixes.now')}
          </span>
        )}
      </button>
    </li>
  )
}
