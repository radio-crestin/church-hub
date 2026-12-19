import { useQueryClient } from '@tanstack/react-query'

import { useMixingMutation } from './useMixingMutation'
import { MIX_LAYERS_QUERY_KEY } from '../constants'
import { deleteMixLayer } from '../service/deleteMixLayer'
import { saveMixLayer } from '../service/saveMixLayer'
import type { LayerRef, LayerValue, MixLayer } from '../types'
import { layerToParam } from '../utils/layerParam'
import { sameLayer } from '../utils/sameLayer'

function withValues(
  layers: MixLayer[],
  layer: LayerRef,
  values: LayerValue[],
): MixLayer[] {
  const others = layers.filter((current) => !sameLayer(current, layer))
  if (values.length === 0) return others
  const saved = layers.find((current) => sameLayer(current, layer))
  return [
    ...others,
    {
      ...layer,
      affectsRoom: saved?.affectsRoom ?? false,
      updatedAt: saved?.updatedAt ?? 0,
      values,
    },
  ]
}

/**
 * Saves a layer's settings as soon as one is added, changed or removed, shown
 * at once; with none left the layer is removed (it no longer overrides
 * anything). One layer's saves run in order.
 */
export function useSaveLayerValues(layer: LayerRef) {
  const queryClient = useQueryClient()
  return useMixingMutation(
    async (values: LayerValue[]) => {
      const layers = queryClient.getQueryData<MixLayer[]>(MIX_LAYERS_QUERY_KEY)
      const exists = layers?.some((current) => sameLayer(current, layer))
      queryClient.setQueryData<MixLayer[]>(MIX_LAYERS_QUERY_KEY, (current) =>
        withValues(current ?? [], layer, values),
      )
      if (values.length > 0) return saveMixLayer(layer, values)
      if (exists) return deleteMixLayer(layer)
      return null
    },
    `mixing-layer-${layerToParam(layer)}`,
  )
}
