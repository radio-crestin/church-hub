import { useTranslation } from 'react-i18next'

import { AddOverride } from './AddOverride'
import { AddToLayer } from './AddToLayer'
import { LayerList } from './LayerList'
import { OverridesPanel } from './OverridesPanel'
import { DEFAULT_LAYER } from '../../constants'
import { useFollowStatus } from '../../hooks/useFollowStatus'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLayers } from '../../hooks/useMixLayers'
import { useSaveLayerValues } from '../../hooks/useSaveLayerValues'
import type { LayerRef } from '../../types'
import { sameLayer } from '../../utils/sameLayer'
import { MixingNotice } from '../MixingNotice'

interface MixesTabProps {
  /** The layer shown, from the page's address; the default mix when none. */
  layer: LayerRef | undefined
  onLayerChange: (layer: LayerRef) => void
}

/**
 * The default mix and its overrides per scene or song: pick one on the left,
 * add settings from the mixer in the middle, and review exactly what it sets
 * on the right. Every change is saved at once.
 */
export function MixesTab({ layer, onLayerChange }: MixesTabProps) {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const { data: layers = [] } = useMixLayers()
  const { data: follow } = useFollowStatus()
  const selected = layer ?? DEFAULT_LAYER
  const save = useSaveLayerValues(selected)

  const defaultMix = layers.find((current) => current.scope === 'default')
  const saved = layers.find((current) => sameLayer(current, selected))
  const values = saved?.values ?? []
  // An override just started sets nothing yet: listed until it does.
  const isUnsaved = selected.scope !== 'default' && !saved
  const listed = isUnsaved
    ? [...layers, { ...selected, values: [], affectsRoom: false, updatedAt: 0 }]
    : layers
  const winning = follow?.following
    ? (follow.activeLayers.at(-1) ?? null)
    : null

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {!canControl && (
        <MixingNotice testId="mixing-mixes-view-only">
          {t('notice.viewOnly')}
        </MixingNotice>
      )}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[15rem_minmax(0,1fr)_20rem] xl:grid-cols-[17rem_minmax(0,1fr)_22rem]">
        <div className="flex min-h-0 flex-col gap-3 rounded-xl border border-line bg-panel p-2 lg:overflow-y-auto scrollbar-thin">
          <p className="px-2 pt-1 text-xs text-fg-hint">{t('mixes.order')}</p>
          <LayerList
            layers={listed}
            winning={winning}
            selected={selected}
            onSelect={onLayerChange}
          />
          {canControl && <AddOverride onAdd={onLayerChange} />}
        </div>
        <AddToLayer
          layer={selected}
          values={values}
          defaultMix={defaultMix}
          affectsRoom={saved?.affectsRoom ?? false}
          mix={mix}
          canEdit={canControl}
          onChange={(next) => save.mutate(next)}
        />
        <OverridesPanel
          layer={selected}
          values={values}
          defaultMix={selected.scope === 'default' ? undefined : defaultMix}
          mix={mix}
          canEdit={canControl}
          onChange={(next) => save.mutate(next)}
        />
      </div>
    </div>
  )
}
