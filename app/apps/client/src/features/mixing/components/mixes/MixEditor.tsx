import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { AddToLayer } from './AddToLayer'
import { LayerName } from './LayerName'
import { OverridesPanel } from './OverridesPanel'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLayers } from '../../hooks/useMixLayers'
import { useSaveLayerValues } from '../../hooks/useSaveLayerValues'
import type { LayerRef } from '../../types'
import { sameLayer } from '../../utils/sameLayer'
import { MixingNotice } from '../MixingNotice'

interface MixEditorProps {
  /** The mix opened from the browser. */
  layer: LayerRef
  onClose: () => void
}

/**
 * A mix opened from the browser: add settings from the mixer on the left,
 * review exactly what it sets on the right. Every change is saved at once.
 */
export function MixEditor({ layer, onClose }: MixEditorProps) {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const { data: layers = [] } = useMixLayers()
  const save = useSaveLayerValues(layer)
  const defaultMix = layers.find((current) => current.scope === 'default')
  const saved = layers.find((current) => sameLayer(current, layer))
  const values = saved?.values ?? []

  return (
    <section
      aria-labelledby="mixing-mix-editor-title"
      data-testid="mixing-mix-editor"
      className="@container flex min-h-0 shrink-0 flex-col gap-3 rounded-xl border border-line bg-panel p-3"
    >
      <div className="flex items-center gap-2">
        <h2
          id="mixing-mix-editor-title"
          className="min-w-0 flex-1 truncate text-base font-semibold text-fg"
        >
          <LayerName layer={layer} />
        </h2>
        <HeaderIconButton label={t('mixes.close')} onClick={onClose}>
          <X strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      {!canControl && (
        <MixingNotice testId="mixing-mixes-view-only">
          {t('notice.viewOnly')}
        </MixingNotice>
      )}
      <div className="grid min-h-0 gap-3 @3xl:grid-cols-[minmax(0,1fr)_20rem] @5xl:grid-cols-[minmax(0,1fr)_22rem]">
        <AddToLayer
          layer={layer}
          values={values}
          defaultMix={defaultMix}
          affectsRoom={saved?.affectsRoom ?? false}
          mix={mix}
          canEdit={canControl}
          onChange={(next) => save.mutate(next)}
        />
        <OverridesPanel
          layer={layer}
          values={values}
          defaultMix={layer.scope === 'default' ? undefined : defaultMix}
          mix={mix}
          canEdit={canControl}
          onChange={(next) => save.mutate(next)}
        />
      </div>
    </section>
  )
}
