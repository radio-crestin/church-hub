import { useTranslation } from 'react-i18next'

import { LayerRow } from './LayerRow'
import { DEFAULT_LAYER } from '../../constants'
import type { LayerRef, MixLayer } from '../../types'
import { sameLayer } from '../../utils/sameLayer'

interface LayerListProps {
  layers: MixLayer[]
  /** The layer that wins now, while the mix follows the service. */
  winning: LayerRef | null
  /** The mix open in the Service view, if one is. */
  selected: LayerRef | null
  /** The browser's search; empty shows every mix. */
  query: string
  onSelect: (layer: LayerRef) => void
}

/** The default mix, then every override; the one in charge now says so. */
export function LayerList({
  layers,
  winning,
  selected,
  query,
  onSelect,
}: LayerListProps) {
  const { t } = useTranslation('mixing')
  const overrides = layers.filter((layer) => layer.scope !== 'default')
  const defaultMix = layers.find((layer) => layer.scope === 'default')
  const needle = query.trim().toLocaleLowerCase()

  return (
    <nav aria-label={t('browser.mixes')} className="flex flex-col gap-3">
      <ul>
        <LayerRow
          layer={DEFAULT_LAYER}
          values={defaultMix ? defaultMix.values : null}
          isWinning={sameLayer(DEFAULT_LAYER, winning)}
          selected={selected}
          query={needle}
          onSelect={onSelect}
        />
      </ul>
      <div>
        <h3 className="px-2 pb-1 text-xs text-fg-hint">
          {t('mixes.overrides')}
        </h3>
        {overrides.length === 0 ? (
          <p className="px-2 text-sm text-fg-hint">{t('mixes.noOverrides')}</p>
        ) : (
          <ul>
            {overrides.map((layer) => (
              <LayerRow
                key={`${layer.scope}:${layer.key}`}
                layer={layer}
                values={layer.values}
                orphaned={layer.orphaned}
                isWinning={sameLayer(layer, winning)}
                selected={selected}
                query={needle}
                onSelect={onSelect}
              />
            ))}
          </ul>
        )}
      </div>
    </nav>
  )
}
