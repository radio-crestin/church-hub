import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AddOverride } from './AddOverride'
import { LayerEditor } from './LayerEditor'
import { LayerList } from './LayerList'
import { DEFAULT_LAYER } from '../../constants'
import { useFollowStatus } from '../../hooks/useFollowStatus'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLayers } from '../../hooks/useMixLayers'
import type { LayerRef } from '../../types'
import { mergeMixValues } from '../../utils/mergeMixValues'
import { sameLayer } from '../../utils/sameLayer'
import { startingValues } from '../../utils/startingValues'
import { withConsoleValues } from '../../utils/withConsoleValues'
import { MixingNotice } from '../MixingNotice'

/**
 * The default mix and its overrides per song, OBS scene or kind of content:
 * pick one on the left, change its settings on the right.
 */
export function MixesTab() {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const { data: layers = [] } = useMixLayers()
  const { data: follow } = useFollowStatus()
  const [selected, setSelected] = useState<LayerRef>(DEFAULT_LAYER)
  const [added, setAdded] = useState<LayerRef | null>(null)

  const defaultMix = layers.find((layer) => layer.scope === 'default')
  const savedLayer = layers.find((layer) => sameLayer(layer, selected))
  const listed =
    added && !layers.some((layer) => sameLayer(layer, added))
      ? [...layers, { ...added, values: [], affectsRoom: false, updatedAt: 0 }]
      : layers
  const winning = follow?.following
    ? (follow.activeLayers.at(-1) ?? null)
    : null

  const startOverride = (layer: LayerRef) => {
    setAdded(layer)
    setSelected(layer)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {!canControl && (
        <MixingNotice testId="mixing-mixes-view-only">
          {t('notice.viewOnly')}
        </MixingNotice>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-2 lg:w-80 lg:shrink-0 lg:overflow-y-auto scrollbar-thin">
          <LayerList
            layers={listed}
            winning={winning}
            selected={selected}
            onSelect={setSelected}
          />
          {canControl && <AddOverride onAdd={startOverride} />}
        </div>
        <section className="min-w-0 flex-1 rounded-xl border border-line bg-panel p-4 lg:overflow-y-auto scrollbar-thin">
          <LayerEditor
            key={`${selected.scope}:${selected.key}:${savedLayer?.updatedAt ?? 'new'}`}
            layer={selected}
            saved={savedLayer?.values ?? null}
            draft={
              selected.scope === 'default'
                ? []
                : startingValues(defaultMix, mix)
            }
            affectsRoom={savedLayer?.affectsRoom ?? false}
            mix={mix}
            fromConsole={(values) =>
              mergeMixValues(
                withConsoleValues(values, mix),
                startingValues(defaultMix, mix),
              )
            }
            canEdit={canControl}
            onClosed={() => {
              setAdded(null)
              setSelected(DEFAULT_LAYER)
            }}
          />
        </section>
      </div>
    </div>
  )
}
