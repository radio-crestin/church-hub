import { useTranslation } from 'react-i18next'

import { LayerName } from './LayerName'
import { DEFAULT_LAYER } from '../../constants'
import type { LayerRef, MixLayer } from '../../types'
import { sameLayer } from '../../utils/sameLayer'

interface LayerListProps {
  layers: MixLayer[]
  /** The layer that wins now, while the mix follows the service. */
  winning: LayerRef | null
  selected: LayerRef
  onSelect: (layer: LayerRef) => void
}

/** The default mix, then every override; the one in charge now says so. */
export function LayerList({
  layers,
  winning,
  selected,
  onSelect,
}: LayerListProps) {
  const { t } = useTranslation('mixing')
  const overrides = layers.filter((layer) => layer.scope !== 'default')
  const defaultMix = layers.find((layer) => layer.scope === 'default')

  const row = (layer: LayerRef, count: number | null) => (
    <li key={`${layer.scope}:${layer.key}`}>
      <button
        type="button"
        aria-current={sameLayer(layer, selected) || undefined}
        onClick={() => onSelect(layer)}
        data-testid={`mixing-layer-${layer.scope}-${layer.key}`}
        className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
          sameLayer(layer, selected)
            ? 'bg-selected text-fg'
            : 'text-fg-body hover:bg-hover'
        }`}
      >
        <span className="min-w-0 flex-1 truncate">
          <LayerName layer={layer} />
        </span>
        {sameLayer(layer, winning) && (
          <span className="shrink-0 text-xs font-medium text-fg">
            {t('mixes.now')}
          </span>
        )}
        <span className="shrink-0 text-xs tabular-nums text-fg-hint">
          {count === null
            ? t('mixes.notSet')
            : t('mixes.settingCount', { count })}
        </span>
      </button>
    </li>
  )

  return (
    <nav aria-label={t('tabs.mixes')} className="flex flex-col gap-3">
      <p className="px-2 pt-1 text-xs text-fg-hint">{t('mixes.order')}</p>
      <ul>
        {row(DEFAULT_LAYER, defaultMix ? defaultMix.values.length : null)}
      </ul>
      <div>
        <h3 className="px-2 pb-1 text-xs text-fg-hint">
          {t('mixes.overrides')}
        </h3>
        {overrides.length === 0 ? (
          <p className="px-2 text-sm text-fg-hint">{t('mixes.noOverrides')}</p>
        ) : (
          <ul>{overrides.map((layer) => row(layer, layer.values.length))}</ul>
        )}
      </div>
    </nav>
  )
}
