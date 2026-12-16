import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { useMixLayers } from './useMixLayers'
import { DEFAULT_LAYER, MIX_LAYERS_QUERY_KEY } from '../constants'
import { deleteMixLayer } from '../service/deleteMixLayer'
import { saveMixLayer } from '../service/saveMixLayer'
import type { LayerRef, MixLayer, MixParam, MixValue } from '../types'
import { createLatestWriter } from '../utils/createLatestWriter'
import { layerToParam } from '../utils/layerParam'
import { layerValuesMap } from '../utils/layerValuesMap'
import { mixingErrorKey } from '../utils/mixingErrorKey'
import { mixValueKey } from '../utils/mixValueKey'
import { sameLayer } from '../utils/sameLayer'
import { sameMixValue } from '../utils/sameMixValue'

const logger = createLogger('app:mixing')

interface LayerSave {
  layer: LayerRef
  values: MixValue[]
}

function withLayerValues(
  layers: MixLayer[],
  { layer, values }: LayerSave,
): MixLayer[] {
  const saved = layers.find((current) => sameLayer(current, layer))
  const others = layers.filter((current) => !sameLayer(current, layer))
  if (values.length === 0) return others
  return [
    ...others,
    {
      ...layer,
      affectsRoom: saved?.affectsRoom ?? false,
      orphaned: saved?.orphaned,
      updatedAt: saved?.updatedAt ?? Date.now(),
      values,
    },
  ]
}

/**
 * Edits one layer the way the Mixer shows it: every change is saved into
 * the layer at once (latest wins while a fader moves); a scene's or song's
 * value set back to the default mix's stops overriding it. `inherited` is
 * what the layer falls back to: the default mix's values, none for the
 * default itself.
 */
export function useLayerEditor(layer: LayerRef) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  const { data: layers = [] } = useMixLayers()
  const isDefault = layer.scope === 'default'

  const saved = layers.find((current) => sameLayer(current, layer))
  const defaultMix = layers.find((current) => sameLayer(current, DEFAULT_LAYER))
  const values = useMemo(() => saved?.values ?? [], [saved])
  const own = useMemo(() => layerValuesMap(values), [values])
  const inherited = useMemo(
    () => layerValuesMap(isDefault ? [] : defaultMix?.values),
    [isDefault, defaultMix],
  )

  const save = useMemo(
    () =>
      createLatestWriter<LayerSave>(
        (next) => layerToParam(next.layer),
        (next) =>
          next.values.length > 0
            ? saveMixLayer(next.layer, next.values)
            : deleteMixLayer(next.layer),
        (error) => {
          logger.warn('Mix layer save refused', { error: String(error) })
          showToast(t(mixingErrorKey(error)), 'error')
          void queryClient.invalidateQueries({ queryKey: MIX_LAYERS_QUERY_KEY })
        },
      ),
    [queryClient, showToast, t],
  )

  const commit = useCallback(
    (change: (current: Map<string, MixValue>) => void) => {
      const cached = queryClient.getQueryData<MixLayer[]>(MIX_LAYERS_QUERY_KEY)
      const current = layerValuesMap(
        cached?.find((candidate) => sameLayer(candidate, layer))?.values,
      )
      change(current)
      const next = { layer, values: [...current.values()] }
      queryClient.setQueryData<MixLayer[]>(MIX_LAYERS_QUERY_KEY, (all) =>
        withLayerValues(all ?? [], next),
      )
      save(next)
    },
    [queryClient, layer, save],
  )

  const write = useCallback(
    (value: MixValue) =>
      commit((current) => {
        const key = mixValueKey(value)
        const fallback = inherited.get(key)
        if (fallback && sameMixValue(fallback.value, value.value)) {
          current.delete(key)
        } else {
          current.set(key, value)
        }
      }),
    [commit, inherited],
  )

  const revert = useCallback(
    (params: MixParam[]) =>
      commit((current) => {
        for (const param of params) current.delete(mixValueKey(param))
      }),
    [commit],
  )

  return { layer, isDefault, values, own, inherited, write, revert }
}

export type LayerEditor = ReturnType<typeof useLayerEditor>
